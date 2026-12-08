import { App } from 'aws-cdk-lib';
import { AppStack } from '../lib/app-stack';

const app = new App();

// Every real deploy names the image to run: `cdk deploy -c imageTag=v20261207.42`. Leaving it
// out by accident would scale the API to zero, so it's only allowed for the very first deploy
// (`-c initial=true`), before any image exists. CI's synth passes a placeholder.
const imageTag = app.node.tryGetContext('imageTag') as string | undefined;
const initial = app.node.tryGetContext('initial') === 'true';
if (!imageTag && !initial) {
  throw new Error(
    'Pass the image to run: -c imageTag=<release tag>, or -c initial=true for the first deploy.',
  );
}

new AppStack(app, 'DftmStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
  imageTag,
  githubRepository:
    (app.node.tryGetContext('githubRepository') as string | undefined) ?? 'andre007/dftm',
});
