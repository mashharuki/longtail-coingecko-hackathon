import { ALERT_KINDS } from "core";
import { z } from "zod";

const noticeSchema = z.object({
  address: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  kind: z.enum(ALERT_KINDS),
  severity: z.enum(["warning", "critical"]),
  percent: z.number().int().min(0).max(100),
  at: z.number().int().positive().max(8.64e15),
});

export type PushNotice = z.infer<typeof noticeSchema>;

export function readPushNotice(search: string): PushNotice | null {
  const query = new URLSearchParams(search);
  if (query.get("push") !== "1") return null;
  const parsed = noticeSchema.safeParse({
    address: query.get("oshi"),
    kind: query.get("kind"),
    severity: query.get("severity"),
    percent: Number(query.get("percent") ?? Number.NaN),
    at: Number(query.get("at")),
  });
  return parsed.success ? parsed.data : null;
}
