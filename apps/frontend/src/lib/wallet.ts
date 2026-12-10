import { SolanaSignTransaction } from "@solana/wallet-standard-features";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect } from "@wallet-standard/features";

/** 取引の署名だけをウォレットに頼む（送信は Jupiter の execute が行う）。mainnet 固定。 */
const CHAIN = "solana:mainnet";

export function solanaWallets(): readonly Wallet[] {
  return getWallets()
    .get()
    .filter((w) => StandardConnect in w.features && SolanaSignTransaction in w.features);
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
          chain: typeof CHAIN;
        }) => Promise<readonly { signedTransaction: Uint8Array }[]>;
      }
    | undefined;
  if (!feature) throw new Error("このウォレットは署名に対応していません");
  const [out] = await feature.signTransaction({ account, transaction, chain: CHAIN });
  if (!out) throw new Error("署名が返りませんでした");
  return out.signedTransaction;
}
