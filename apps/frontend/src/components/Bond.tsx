import { Cluster, Stack, Text } from "lism-css/react";
import { useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import { type Bond, resultOf, stories } from "../lib/bond.ts";
import { type Gesture, gestures, type ReplayRecord } from "../lib/demo.ts";
import { type Report, toCharacterInput } from "../lib/report.ts";
import { IdolPortrait } from "./Stage.tsx";

export function BondBar({
  bond,
  report,
  celebrate,
}: {
  bond: Bond;
  report: Report;
  celebrate: boolean;
}) {
  const { t, usd } = useI18n();
  const [page, setPage] = useState<number | null>(null);
  const story = stories[page !== null && page < bond.opened ? page : bond.opened - 1];
  return (
    <details className="c--bond">
      <summary>
        <span className="c--bond_icon" aria-hidden="true">
          ♥
        </span>
        <span className="c--bond_level">
          <b>
            Lv.{bond.level + 1} · {t(`bond.stage.${bond.stage}`)}
          </b>
          <progress aria-label={t("bond.label")} value={bond.score} max={100} />
        </span>
        <span className="c--bond_points">
          {t("bond.label")} <b>{bond.score}</b>/100
        </span>
        <span className="c--bond_link">
          {t("bond.album")} · {bond.opened}/5
        </span>
        {celebrate && (
          <span className="c--bond_pop" aria-hidden="true">
            ♥　✦　♥　✦　♥
          </span>
        )}
      </summary>
      <Stack p="20" g="15">
        <Text fz="s">
          {t("bond.stats", {
            count: bond.count,
            total: (bond.total > 0 ? "+" : "") + usd(bond.total),
          })}
        </Text>
        <Text fz="xs" c="text-2">
          {t("bond.rules")}
        </Text>
        <div className="c--keepsakes">
          {stories.map((key, i) => (
            <button
              key={key}
              type="button"
              disabled={i >= bond.opened}
              aria-pressed={key === story}
              onClick={() => setPage(i)}
            >
              <span aria-hidden="true">{i >= bond.opened ? "♡" : "♥"}</span>
              {(i + 1) * 20}
            </button>
          ))}
        </div>
        {story ? (
          <div className="c--memory" data-story={story} aria-live="polite">
            <div className="c--memory_face">
              <IdolPortrait
                portrait={{
                  ...toCharacterInput(report),
                  expression: story === "rain" || story === "promise" ? "shy" : "smile",
                  pose:
                    story === "festival" ? "wave" : story === "encore" ? "reach-out" : undefined,
                }}
                label={report.snapshot.symbol}
              />
            </div>
            <div>
              <strong>{t(`bond.title.${story}`)}</strong>
              <p>{t(`bond.story.${story}`)}</p>
            </div>
          </div>
        ) : (
          <Text>{t("bond.lock")}</Text>
        )}
      </Stack>
    </details>
  );
}

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
export function AfterScene({
  bond,
  record,
  onGesture,
}: {
  bond: Bond;
  record: ReplayRecord;
  onGesture: (g: Gesture) => boolean;
}) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const story = stories[bond.opened - 1];
  return (
    <Stack g="10" className="c--after">
      <strong>
        ♥ {t("bond.label")} {signed(bond.delta)} · {bond.score}/100
      </strong>
      <Text fz="s">
        {[
          bond.bonus ? `${t("bond.first")} +8` : null,
          `${t(`bond.reason.${resultOf(record)}`)} ${signed(bond.change)}`,
          record.gesture ? `${t("bond.together")} ${signed(bond.together)}` : null,
        ]
          .filter(Boolean)
          .join("　")}
      </Text>
      {bond.unlocked && story && (
        <div className="c--unlock">
          <b>
            ✦ Lv.{bond.level + 1} · {t("bond.unlock")} · {t(`bond.title.${story}`)}
          </b>
          <p>{t(`bond.story.${story}`)}</p>
        </div>
      )}
      {record.gesture ? (
        <Text>{t(`bond.reply.${record.gesture}`)}</Text>
      ) : (
        <>
          <Text fw="bold">{t("bond.invite")}</Text>
          <Cluster g="10">
            {gestures.map((g) => (
              <button
                type="button"
                key={g}
                className="c--button c--button--sub"
                onClick={() => setFailed(!onGesture(g))}
              >
                {t(`bond.action.${g}`)}
              </button>
            ))}
          </Cluster>
        </>
      )}
      {failed && <Text role="alert">{t("replay.saveFailed")}</Text>}
    </Stack>
  );
}
