#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { OshiScoutStack } from "../lib/oshi-scout-stack";

const app = new cdk.App();

// 例: cdk deploy -c allowedOrigins=https://oshi.example.com,https://*.vercel.app
const origins = app.node.tryGetContext("allowedOrigins") as string | undefined;

new OshiScoutStack(app, "OshiScoutStack", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  allowedOrigins: origins
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean),
});
