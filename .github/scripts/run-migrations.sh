#!/usr/bin/env bash
# Runs `migrate.js up` from a given image as a one-off ECS task and fails if it fails.
#
# The migration task definition (created by CDK) has the database settings, secrets, log
# configuration and the command `node --enable-source-maps dist/migrate.js up`. This script
# registers a new revision of it with IMAGE, runs it, waits, and checks the exit code.
#
# Required env: IMAGE, CLUSTER, TASK_FAMILY, NETWORK_CONFIGURATION
#   NETWORK_CONFIGURATION is the awsvpcConfiguration, e.g.
#   awsvpcConfiguration={subnets=[subnet-a,subnet-b],securityGroups=[sg-x],assignPublicIp=DISABLED}
set -euo pipefail

: "${IMAGE:?}" "${CLUSTER:?}" "${TASK_FAMILY:?}" "${NETWORK_CONFIGURATION:?}"

current=$(aws ecs describe-task-definition --task-definition "$TASK_FAMILY" --query taskDefinition)
container=$(jq -r '.containerDefinitions[0].name' <<<"$current")
next=$(jq --arg image "$IMAGE" '
  .containerDefinitions[0].image = $image
  | del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities,
        .registeredAt, .registeredBy)' <<<"$current")
task_definition=$(aws ecs register-task-definition --cli-input-json "$next" \
  --query taskDefinition.taskDefinitionArn --output text)
echo "Registered $task_definition with $IMAGE"

task=$(aws ecs run-task \
  --cluster "$CLUSTER" \
  --task-definition "$task_definition" \
  --launch-type FARGATE \
  --network-configuration "$NETWORK_CONFIGURATION" \
  --started-by "github-${GITHUB_RUN_ID:-local}" \
  --query 'tasks[0].taskArn' --output text)
echo "Started $task"

# `wait tasks-stopped` gives up after 10 minutes; a migration that takes longer needs a
# different plan anyway (run it out of band, in batches).
aws ecs wait tasks-stopped --cluster "$CLUSTER" --tasks "$task"

result=$(aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$task" \
  --query "tasks[0].{code: containers[?name=='$container'] | [0].exitCode, reason: stoppedReason}")
echo "Migration task stopped: $result"
[ "$(jq -r '.code' <<<"$result")" = "0" ]
