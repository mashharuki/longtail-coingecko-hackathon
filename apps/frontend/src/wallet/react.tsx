import type { Wallet, WalletAccount } from "@wallet-standard/base";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { clearWalletName, loadWalletName, saveWalletName } from "../lib/storage.ts";
import {
  connectWallet,
  disconnectWallet,
  solanaWallets,
  supportsNetwork,
  watchAccounts,
  watchWallets,
} from "../lib/wallet.ts";
import { useNetwork } from "../network/react.tsx";

interface Connected {
  wallet: Wallet;
  account: WalletAccount;
}

interface Value {
  /** いまのネットワークで使えるウォレット */
  wallets: readonly Wallet[];
  connected: Connected | null;
  /** つないでいるウォレットが、いまのネットワークに対応しているか */
  supported: boolean;
  connecting: boolean;
  /** 利用者が押した接続が失敗した（自動接続の失敗は出さない） */
  failed: boolean;
  connect: (wallet: Wallet) => Promise<void>;
  disconnect: () => Promise<void>;
}

const Ctx = createContext<Value | null>(null);

/**
 * ウォレットの接続状態。開いたときに、前回つないだウォレットへ確認なしでつなぎ直す。
 * 初回は、ブラウザが勝手につなぐことはできないので、利用者が1回押して許可する。
 * 保存するのはウォレットの名前だけ（アドレスや鍵は保存しない）。
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  const { network } = useNetwork();
  const [wallets, setWallets] = useState(() => solanaWallets(network));
  const [connected, setConnected] = useState<Connected | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [failed, setFailed] = useState(false);
  const triedAuto = useRef(false);

  useEffect(() => {
    const refresh = () => setWallets(solanaWallets(network));
    refresh();
    return watchWallets(refresh);
  }, [network]);

  const connect = useCallback(async (wallet: Wallet, silent = false) => {
    setConnecting(true);
    setFailed(false);
    try {
      const account = await connectWallet(wallet, { silent });
      setConnected({ wallet, account });
      saveWalletName(localStorage, wallet.name);
    } catch {
      if (!silent) setFailed(true);
    } finally {
      setConnecting(false);
    }
  }, []);

  // 拡張機能は少し遅れて現れることがあるので、現れるたびに、前回のウォレットがあるか見る（1回だけ）
  useEffect(() => {
    if (triedAuto.current || connected) return;
    const name = loadWalletName(localStorage);
    const wallet = name ? wallets.find((w) => w.name === name) : undefined;
    if (!wallet) return;
    triedAuto.current = true;
    void connect(wallet, true);
  }, [wallets, connected, connect]);

  // ウォレット側でアカウントを切り替えた／切断したとき
  const current = connected?.wallet ?? null;
  useEffect(() => {
    if (!current) return;
    return watchAccounts(current, (accounts) => {
      const account = accounts[0];
      setConnected(account ? { wallet: current, account } : null);
    });
  }, [current]);

  const disconnect = useCallback(async () => {
    triedAuto.current = true;
    clearWalletName(localStorage);
    const wallet = connected?.wallet;
    setConnected(null);
    if (wallet) await disconnectWallet(wallet);
  }, [connected]);

  const value = useMemo<Value>(
    () => ({
      wallets,
      connected,
      supported: connected ? supportsNetwork(connected.wallet, network) : true,
      connecting,
      failed,
      connect: (w) => connect(w),
      disconnect,
    }),
    [wallets, connected, network, connecting, failed, connect, disconnect],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet must be used inside WalletProvider");
  return v;
}
