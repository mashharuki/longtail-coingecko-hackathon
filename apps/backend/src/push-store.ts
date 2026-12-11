import {
  type AttributeValue,
  ConditionalCheckFailedException,
  DeleteItemCommand,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  ScanCommand,
} from "@aws-sdk/client-dynamodb";
import type { PushStore, PushWatch } from "./push.ts";

const attributes = (id: string) => ({ id: { S: id } });
const fromItem = (item?: Record<string, AttributeValue>): PushWatch | null =>
  item?.payload?.S ? JSON.parse(item.payload.S) : null;

async function conditional(operation: () => Promise<unknown>) {
  try {
    await operation();
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}

export function createPushStore(TableName: string): PushStore {
  const client = new DynamoDBClient({ maxAttempts: 2 });
  return {
    async get(id) {
      const result = await client.send(
        new GetItemCommand({ TableName, Key: attributes(id), ConsistentRead: true }),
      );
      return fromItem(result.Item);
    },
    put(next, expected) {
      return conditional(() =>
        client.send(
          new PutItemCommand({
            TableName,
            Item: {
              ...attributes(next.id),
              revision: { S: next.revision },
              payload: { S: JSON.stringify(next) },
            },
            ConditionExpression:
              expected === null ? "attribute_not_exists(id)" : "revision = :expected",
            ExpressionAttributeValues:
              expected === null ? undefined : { ":expected": { S: expected } },
          }),
        ),
      );
    },
    remove(id, expected) {
      return conditional(() =>
        client.send(
          new DeleteItemCommand({
            TableName,
            Key: attributes(id),
            ConditionExpression: "revision = :expected",
            ExpressionAttributeValues: { ":expected": { S: expected } },
          }),
        ),
      );
    },
    async *list() {
      let start: Record<string, AttributeValue> | undefined;
      do {
        const page = await client.send(
          new ScanCommand({ TableName, ExclusiveStartKey: start, ConsistentRead: true }),
        );
        for (const item of page.Items ?? []) {
          const watch = fromItem(item);
          if (watch) yield watch;
        }
        start = page.LastEvaluatedKey;
      } while (start);
    },
  };
}
