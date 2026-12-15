import { Text } from "lism-css/react";
import { useEffect, useRef } from "react";
import { useI18n } from "../i18n/react.tsx";

export interface QuoteRow {
  label: string;
  value: string;
  strong?: boolean;
  warn?: boolean;
}

/**
 * 署名の前の確認画面。狭いサイドパネルでは数字が折り返して読めないので、画面の中央に出す。
 * 閉じる（Esc、キャンセル）と、署名には進まない。
 */
export function QuoteModal({
  title,
  rows,
  warning,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  rows: QuoteRow[];
  warning: string | null;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="c--modal"
      aria-labelledby="quote-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <h3 id="quote-title" className="c--modal_title">
        {title}
      </h3>
      <dl className="c--quote_rows">
        {rows.map((r) => (
          <div key={r.label} className="c--quote_row">
            <dt>{r.label}</dt>
            <dd data-warn={r.warn === true} data-strong={r.strong === true}>
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
      {warning && (
        <Text as="p" fz="s" role="alert">
          {warning}
        </Text>
      )}
      <div className="c--modal_actions">
        <button className="c--button c--button--sub" type="button" onClick={onCancel}>
          {t("trade.cancel")}
        </button>
        <button className="c--button" type="button" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
