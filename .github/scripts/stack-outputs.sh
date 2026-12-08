#!/usr/bin/env bash
# Exports the CDK stack's outputs to the next steps of the job, as environment variables
# (AppUrl -> APP_URL, WebBucketName -> WEB_BUCKET_NAME, ...) and as step outputs.
# This way GitHub only stores AWS_REGION and AWS_ROLE_ARN; everything else comes from AWS.
set -euo pipefail

aws cloudformation describe-stacks --stack-name "${STACK_NAME:-DftmStack}" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output text |
  while read -r key value; do
    name=$(sed -E 's/([a-z0-9])([A-Z])/\1_\2/g' <<<"$key" | tr '[:lower:]' '[:upper:]')
    echo "$name=$value" >>"$GITHUB_ENV"
    echo "$(tr '[:upper:]' '[:lower:]' <<<"$name")=$value" >>"$GITHUB_OUTPUT"
    echo "$name=$value"
  done
