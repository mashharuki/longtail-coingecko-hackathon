import "lism-css/main.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { I18nProvider } from "./i18n/react.tsx";
import { NetworkProvider } from "./network/react.tsx";
import { WalletProvider } from "./wallet/react.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("#root not found");

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <NetworkProvider>
        <WalletProvider>
          <App />
        </WalletProvider>
      </NetworkProvider>
    </I18nProvider>
  </StrictMode>,
);

// 画面の骨組みをオフラインでも開けるようにする。開発中は登録しない（古い画面が残るため）
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // 登録できなくてもアプリは普通に動く
    });
  });
}
