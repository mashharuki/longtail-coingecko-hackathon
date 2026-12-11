import {
  SolanaSignAndSendTransaction,
  SolanaSignTransaction,
} from "@solana/wallet-standard-features";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect } from "@wallet-standard/features";
import { CHAIN, type Network } from "./network.ts";

/**
 * 使えるウォレット。mainnet は署名だけ頼む（送信は Jupiter の execute が行う）。
 * devnet はウォレットに署名と送信まで頼み、そのネットワークに対応しているものだけを出す。
 */
export function solanaWallets(network: Network = "mainnet"): readonly Wallet[] {
  return getWallets()
    .get()
    .filter((w) => {
      if (!(StandardConnect in w.features)) return false;
      if (network === "mainnet") return SolanaSignTransaction in w.features;
      return SolanaSignAndSendTransaction in w.features && w.chains.includes(CHAIN.devnet);
    });
}

/** ウォレットの追加（拡張機能の読み込み）を購読する。戻り値で購読解除。 */
export function watchWallets(onChange: () => void): () => void {
  const api = getWallets();
  const off = [api.on("register", onChange), api.on("unregister", onChange)];
  return () => {
    for (const f of off) f();
  };
}

export async function connectWallet(wallet: Wallet): Promise<WalletAccount> {
  const feature = wallet.features[StandardConnect] as
    | { connect: () => Promise<{ accounts: readonly WalletAccount[] }> }
    | undefined;
  if (!feature) throw new Error("このウォレットは接続に対応していません");
  const { accounts } = await feature.connect();
  const account = accounts[0];
  if (!account) throw new Error("ウォレットのアカウントが選ばれませんでした");
  return account;
}

/** mainnet：署名だけ。 */
export async function signTransaction(
  wallet: Wallet,
  account: WalletAccount,
  transaction: Uint8Array,
): Promise<Uint8Array> {
  const feature = wallet.features[SolanaSignTransaction] as
    | {
        signTransaction: (input: {
          account: WalletAccount;
          transaction: Uint8Array;
          chain: typeof CHAIN.mainnet;
        }) => Promise<readonly { signedTransaction: Uint8Array }[]>;
      }
    | undefined;
  if (!feature) throw new Error("このウォレットは署名に対応していません");
  const [out] = await feature.signTransaction({ account, transaction, chain: CHAIN.mainnet });
  if (!out) throw new Error("署名が返りませんでした");
  return out.signedTransaction;
}

/** devnet：ウォレットが署名して、そのネットワークに送る。署名（バイト列）を返す。 */
export async function signAndSendTransaction(
  wallet: Wallet,
  account: WalletAccount,
  transaction: Uint8Array,
): Promise<Uint8Array> {
  const feature = wallet.features[SolanaSignAndSendTransaction] as
    | {
        signAndSendTransaction: (input: {
          account: WalletAccount;
          transaction: Uint8Array;
          chain: typeof CHAIN.devnet;
        }) => Promise<readonly { signature: Uint8Array }[]>;
      }
    | undefined;
  if (!feature) throw new Error("このウォレットは署名と送信に対応していません");
  const [out] = await feature.signAndSendTransaction({
    account,
    transaction,
    chain: CHAIN.devnet,
  });
  if (!out) throw new Error("署名が返りませんでした");
  return out.signature;
}
