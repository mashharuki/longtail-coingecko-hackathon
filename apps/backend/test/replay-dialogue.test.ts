import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ConverseCommandOutput,
} from "@aws-sdk/client-bedrock-runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { createReplayDialogue } from "../src/replay-dialogue.ts";

const scene = {
  lang: "ja",
  traits: { shy: 0.8, selfish: 0.2, moody: 0.4, newborn: 0.1, popular: 0.3 },
  choice: "half",
  previousChoice: "wait",
} as const;

function post(app: ReturnType<typeof createApp>, body: unknown) {
  return app.request("/replay/dialogue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const converse: { send(command: ConverseCommand): Promise<ConverseCommandOutput> } =
  BedrockRuntimeClient.prototype;

afterEach(() => vi.restoreAllMocks());

describe("replay dialogue", () => {
  it("sends only the decision scene to Bedrock and returns its line", async () => {
    const line = "前は待ったよね。今回は半分だけ、一緒に見届けようか。";
    const send = vi.spyOn(converse, "send").mockResolvedValue({
      $metadata: {},
      usage: undefined,
      metrics: undefined,
      stopReason: "end_turn",
      output: { message: { role: "assistant", content: [{ text: line }] } },
    });
    const replayDialogue = createReplayDialogue("test-profile", "ap-northeast-1");
    const response = await post(createApp({ client: null, replayDialogue }), scene);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ line });
    const command = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(ConverseCommand);
    if (!(command instanceof ConverseCommand)) throw new Error("Expected ConverseCommand");
    expect(command.input).toMatchObject({
      modelId: "test-profile",
      system: [{ text: expect.stringContaining("The next market move is unknown") }],
      messages: [
        {
          role: "user",
          content: [
            {
              text: JSON.stringify({
                lang: scene.lang,
                traits: scene.traits,
                playerCurrentChoice: scene.choice,
                playerPreviousChoice: scene.previousChoice,
              }),
            },
          ],
        },
      ],
      inferenceConfig: { maxTokens: 180 },
    });
    expect(command.input.toolConfig).toBeUndefined();
  });

  it("rejects unexpected outcome or wallet data before model invocation", async () => {
    const dialogue = vi.fn(async () => "hello");
    const app = createApp({ client: null, replayDialogue: dialogue });
    const response = await post(app, { ...scene, wallet: "unexpected", pnl: 100 });
    expect(response.status).toBe(400);
    expect(dialogue).not.toHaveBeenCalled();
  });

  it("accepts a first replay and returns 503 if the model is unavailable", async () => {
    const input = { ...scene, previousChoice: null };
    const dialogue = vi.fn(async () => {
      throw new Error("not available");
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await post(createApp({ client: null, replayDialogue: dialogue }), input)).status).toBe(
      503,
    );
    expect(dialogue).toHaveBeenCalledWith(input);
    expect((await post(createApp({ client: null }), input)).status).toBe(503);
  });

  it("does not pass a cut-off line to the frontend", async () => {
    vi.spyOn(converse, "send").mockResolvedValue({
      $metadata: {},
      usage: undefined,
      metrics: undefined,
      stopReason: "max_tokens",
      output: { message: { role: "assistant", content: [{ text: "切れた台詞" }] } },
    });
    const replayDialogue = createReplayDialogue("test-profile", "ap-northeast-1");
    expect((await post(createApp({ client: null, replayDialogue }), scene)).status).toBe(503);
  });
});
