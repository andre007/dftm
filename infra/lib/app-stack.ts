import {
  CfnOutput,
  Duration,
  Fn,
  RemovalPolicy,
  Stack,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_ec2 as ec2,
  aws_ecr as ecr,
  aws_ecs as ecs,
  aws_ecs_patterns as ecsPatterns,
  aws_elasticloadbalancingv2 as elbv2,
  aws_iam as iam,
  aws_logs as logs,
  aws_rds as rds,
  aws_s3 as s3,
  aws_secretsmanager as secretsmanager,
  custom_resources as cr,
  type StackProps,
} from 'aws-cdk-lib';
import type { Construct } from 'constructs';

export interface AppStackProps extends StackProps {
  readonly imageTag: string | undefined;
  readonly githubRepository: string;
}

const CONTAINER_PORT = 3000;
const DB_NAME = 'tasks';
const ORIGIN_VERIFY_HEADER = 'X-Origin-Verify';

export class AppStack extends Stack {
  constructor(scope: Construct, id: string, props: AppStackProps) {
    super(scope, id, props);
    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC },
        { name: 'db', subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      ],
    });


    const repository = new ecr.Repository(this, 'ApiRepository', {
      imageTagMutability: ecr.TagMutability.IMMUTABLE,
      imageScanOnPush: true,
      lifecycleRules: [{ maxImageCount: 30 }],
      removalPolicy: RemovalPolicy.DESTROY,
      emptyOnDelete: true,
    });


    const db = new rds.DatabaseInstance(this, 'Database', {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_17 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      credentials: rds.Credentials.fromGeneratedSecret('tasks_admin'),
      databaseName: DB_NAME,
      allocatedStorage: 20,
      storageEncrypted: true,
      multiAz: false,
      publiclyAccessible: false,
      backupRetention: Duration.days(7),
      removalPolicy: RemovalPolicy.SNAPSHOT,
    });
    const dbSecret = db.secret!;

    // Key for the request-body HMAC in error logs (LOG_BODY_HMAC_KEY).
    const logHmacKey = new secretsmanager.Secret(this, 'LogBodyHmacKey', {
      generateSecretString: { passwordLength: 32, excludePunctuation: true },
    });

    const logGroup = new logs.LogGroup(this, 'ApiLogs', {
      retention: logs.RetentionDays.TWO_WEEKS,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // Shared by the service and the migration task, so both see the same database.
    const image = ecs.ContainerImage.fromEcrRepository(repository, props.imageTag ?? 'none');
    const environment = {
      LOG_LEVEL: 'info',
      DB_HOST: db.dbInstanceEndpointAddress,
      DB_PORT: db.dbInstanceEndpointPort,
      DB_NAME,
      DB_SSL: 'true',
    };
    const secrets = {
      DB_USER: ecs.Secret.fromSecretsManager(dbSecret, 'username'),
      DB_PASSWORD: ecs.Secret.fromSecretsManager(dbSecret, 'password'),
      LOG_BODY_HMAC_KEY: ecs.Secret.fromSecretsManager(logHmacKey),
    };

    const cluster = new ecs.Cluster(this, 'Cluster', { vpc });


    const api = new ecsPatterns.ApplicationLoadBalancedFargateService(this, 'Api', {
      cluster,
      cpu: 256,
      memoryLimitMiB: 512,
      desiredCount: props.imageTag ? 1 : 0,
      taskSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      assignPublicIp: true,
      publicLoadBalancer: true,
      openListener: false,
      taskImageOptions: {
        image,
        containerName: 'api',
        containerPort: CONTAINER_PORT,
        environment,
        secrets,
        logDriver: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: 'api' }),
      },
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      circuitBreaker: { enable: true, rollback: true },
      healthCheckGracePeriod: Duration.seconds(30),
    });
    api.targetGroup.configureHealthCheck({
      path: '/live',
      interval: Duration.seconds(15),
      healthyThresholdCount: 2,
      unhealthyThresholdCount: 3,
    });
    api.targetGroup.setAttribute('deregistration_delay.timeout_seconds', '30');

    const cloudFrontPrefixList = new cr.AwsCustomResource(this, 'CloudFrontPrefixList', {
      onUpdate: {
        service: 'EC2',
        action: 'DescribeManagedPrefixLists',
        parameters: {
          Filters: [
            { Name: 'prefix-list-name', Values: ['com.amazonaws.global.cloudfront.origin-facing'] },
          ],
        },
        physicalResourceId: cr.PhysicalResourceId.of('cloudfront-origin-facing'),
        outputPaths: ['PrefixLists.0.PrefixListId'],
      },
      policy: cr.AwsCustomResourcePolicy.fromSdkCalls({
        resources: cr.AwsCustomResourcePolicy.ANY_RESOURCE,
      }),
      installLatestAwsSdk: false,
    });
    api.loadBalancer.connections.allowFrom(
      ec2.Peer.prefixList(cloudFrontPrefixList.getResponseField('PrefixLists.0.PrefixListId')),
      ec2.Port.tcp(80),
      'CloudFront origin-facing',
    );

    const originVerify = new secretsmanager.Secret(this, 'OriginVerifySecret', {
      description: `${ORIGIN_VERIFY_HEADER} header value, sent by CloudFront to the ALB`,
      generateSecretString: { passwordLength: 40, excludePunctuation: true },
    });
    const originVerifyValue = originVerify.secretValue.unsafeUnwrap();
    (api.listener.node.defaultChild as elbv2.CfnListener).defaultActions = [
      {
        type: 'fixed-response',
        fixedResponseConfig: {
          statusCode: '403',
          contentType: 'text/plain',
          messageBody: 'Forbidden',
        },
      },
    ];
    api.listener.addAction('FromCloudFront', {
      priority: 1,
      conditions: [elbv2.ListenerCondition.httpHeader(ORIGIN_VERIFY_HEADER, [originVerifyValue])],
      action: elbv2.ListenerAction.forward([api.targetGroup]),
    });
    db.connections.allowDefaultPortFrom(api.service, 'API tasks');

    // One-off migration task: same image, same settings, different command. The Release
    // workflow registers a revision with the new image and runs it before the deploy.
    const migrationTask = new ecs.FargateTaskDefinition(this, 'MigrationTask', {
      cpu: 256,
      memoryLimitMiB: 512,
    });
    migrationTask.addContainer('migrate', {
      image,
      command: ['node', '--enable-source-maps', 'dist/migrate.js', 'up'],
      environment,
      secrets,
      logging: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: 'migrate' }),
    });
    const migrationSecurityGroup = new ec2.SecurityGroup(this, 'MigrationSecurityGroup', {
      vpc,
      description: 'One-off migration tasks',
    });
    db.connections.allowDefaultPortFrom(migrationSecurityGroup, 'Migration tasks');

    // The React build. Private bucket, read only by CloudFront (OAC). Each release is uploaded
    // to releases/<tag>/ and the live one is copied to site/, which CloudFront serves.
    const webBucket = new s3.Bucket(this, 'WebBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // The API keeps its own paths (/tasks, /health); CloudFront serves it under /api.
    const stripApiPrefix = new cloudfront.Function(this, 'StripApiPrefix', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        'function handler(event) { var r = event.request; r.uri = r.uri.substring(4) || "/"; return r; }',
      ),
    });

    // One URL for the UI and the API: same origin, so no CORS. The CDN caches the UI's hashed
    // assets for a year (they're uploaded as immutable); index.html is revalidated (no-cache).
    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      comment: 'Tasks app',
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(webBucket, { originPath: '/site' }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
      },
      additionalBehaviors: {
        '/api/*': {
          origin: new origins.LoadBalancerV2Origin(api.loadBalancer, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
            customHeaders: { [ORIGIN_VERIFY_HEADER]: originVerifyValue },
          }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          functionAssociations: [
            {
              function: stripApiPrefix,
              eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
            },
          ],
        },
      },
    });

    const github = new iam.OidcProviderNative(this, 'GitHubOidc', {
      url: 'https://token.actions.githubusercontent.com',
      clientIds: ['sts.amazonaws.com'],
    });
    const deployRole = new iam.Role(this, 'GitHubDeployRole', {
      description: `GitHub Actions deploys of ${props.githubRepository}`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(github.oidcProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': `repo:${props.githubRepository}:environment:production`,
        },
      }),
    });
    repository.grantPullPush(deployRole);
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecr:DescribeImages'],
        resources: [repository.repositoryArn],
      }),
    );
    webBucket.grantReadWrite(deployRole);
    distribution.grantCreateInvalidation(deployRole);
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudformation:DescribeStacks'],
        resources: [this.stackId],
      }),
    );
    // Migrations: register a revision of the migration task with the new image, run it, wait.
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:DescribeTaskDefinition', 'ecs:RegisterTaskDefinition'],
        resources: ['*'],
      }),
    );
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:RunTask'],
        resources: [
          `arn:${this.partition}:ecs:${this.region}:${this.account}:task-definition/${migrationTask.family}:*`,
        ],
      }),
    );
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:DescribeTasks'],
        resources: ['*'],
        conditions: { ArnEquals: { 'ecs:cluster': cluster.clusterArn } },
      }),
    );
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [migrationTask.taskRole.roleArn, migrationTask.obtainExecutionRole().roleArn],
      }),
    );
    // `cdk deploy` itself runs through the bootstrap roles (deploy, file publishing, lookup).
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['sts:AssumeRole'],
        resources: [
          `arn:${this.partition}:iam::${this.account}:role/cdk-hnb659fds-*-${this.account}-${this.region}`,
        ],
      }),
    );

    // Read by the workflows at run time (aws cloudformation describe-stacks), so GitHub only
    // needs AWS_REGION, AWS_ROLE_ARN and DEPLOY_ENABLED.
    const outputs: Record<string, string> = {
      AppUrl: `https://${distribution.distributionDomainName}`,
      DeployRoleArn: deployRole.roleArn,
      EcrRepositoryName: repository.repositoryName,
      EcsClusterName: cluster.clusterName,
      MigrationTaskFamily: migrationTask.family,
      MigrationNetworkConfiguration: Fn.join('', [
        'awsvpcConfiguration={subnets=[',
        Fn.join(
          ',',
          vpc.publicSubnets.map((subnet) => subnet.subnetId),
        ),
        '],securityGroups=[',
        migrationSecurityGroup.securityGroupId,
        '],assignPublicIp=ENABLED}',
      ]),
      WebBucketName: webBucket.bucketName,
      DistributionId: distribution.distributionId,
      ApiLogGroupName: logGroup.logGroupName,
    };
    for (const [name, value] of Object.entries(outputs)) {
      new CfnOutput(this, name, { value });
    }
  }
}
