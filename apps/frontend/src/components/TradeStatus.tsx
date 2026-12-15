import { Text } from "lism-css/react";
import type { MessageKey } from "../i18n/messages.ts";
import { useI18n } from "../i18n/react.tsx";
import { type AppError, errorKey } from "../lib/errors.ts";

/** 取引の進み具合と、失敗の理由。売る・買う・テストスワップで同じ見せ方にする。 */
export function TradeStatus({
  step,
  error,
}: {
  step: "ordering" | "preparing" | "signing" | "executing" | "executingBuy" | null;
  error: AppError | null;
}) {
  const { t } = useI18n();
  return (
    <>
      {step && (
        <Text as="p" fz="s" aria-live="polite">
          {t(`step.${step}` satisfies MessageKey)}
        </Text>
      )}
      {error && (
        <Text as="p" fz="s" role="alert">
          {t(errorKey(error), { code: error.code ?? "" })}
        </Text>
      )}
    </>
  );
}
