import { Lism, Stack, Text } from "lism-css/react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import { LangSwitch } from "./LangSwitch.tsx";
import { NetworkSwitch } from "./NetworkSwitch.tsx";

const SOURCE_URL = "https://github.com/mashharuki/longtail-coingecko-hackathon";
const COINGECKO_URL = "https://www.coingecko.com/en/api";

/**
 * ヘッダーの操作をまとめたハンバーガーメニュー。PC ではヘッダーの右上、スマホでは画面の右下に出る
 * （位置は CSS）。外側を押すか Escape で閉じる。
 */
export function HeaderMenu() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="c--menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="c--menu_button"
        aria-expanded={open}
        aria-controls="app-menu"
        aria-label={open ? t("menu.close") : t("menu.open")}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="c--menu_bar" aria-hidden="true" />
        <span className="c--menu_bar" aria-hidden="true" />
        <span className="c--menu_bar" aria-hidden="true" />
      </button>
      {open && (
        <Stack id="app-menu" className="c--menu_panel" g="20" p="20" bdrs="30">
          <Stack g="10">
            <Text as="p" fz="xs" c="text-2">
              {t("network.label")}
            </Text>
            <NetworkSwitch />
          </Stack>
          <Stack g="10">
            <Text as="p" fz="xs" c="text-2">
              {t("lang.label")}
            </Text>
            <LangSwitch />
          </Stack>
          <Stack as="ul" g="10" fz="s">
            <li>
              <Lism as="a" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                {t("menu.source")}
              </Lism>
            </li>
            <li>
              <Lism as="a" href={COINGECKO_URL} target="_blank" rel="noopener noreferrer">
                Data provided by CoinGecko
              </Lism>
            </li>
          </Stack>
        </Stack>
      )}
    </div>
  );
}
