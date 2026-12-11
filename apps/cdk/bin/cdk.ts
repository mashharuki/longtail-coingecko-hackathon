#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { OshiScoutStack } from "../lib/oshi-scout-stack";

const app = new cdk.App();

// 例: cdk deploy -c allowedOrigins=https://oshi.example.com,https://*.vercel.app
const origins = app.node.tryGetContext("allowedOrigins") as string | undefined;

const publicKey = app.node.tryGetContext("webPushPublicKey") as string | undefined;
const subject = app.node.tryGetContext("webPushSubject") as string | undefined;
if (Boolean(publicKey) !== Boolean(subject)) {
  throw new Error("Set both webPushPublicKey and webPushSubject to enable push notifications");
}

new OshiScoutStack(app, "OshiScoutStack", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  webPush: publicKey && subject ? { publicKey, subject } : undefined,
  allowedOrigins: origins
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean),
});
