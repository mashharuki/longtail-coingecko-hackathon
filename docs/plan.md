# 推しスカウト 実装計画

- 作成：2026-12-10 23:20 JST
- 前提：[product-brief.md](./product-brief.md)。提出トラックは Consumer Apps
- 完成の判定：審査員が README だけで動かせ、デモで「銘柄入力 → キャラ登場（根拠の数値つき）→ 不調（デモ再生データと明示）→ 承認 → mainnet 少額の売却 Tx」が一続きで動くこと

## 既存リポジトリとの対応
brief の案とディレクトリ名が違うので、既存の名前に合わせる。
| brief | このリポジトリ |
|---|---|
| apps/web | apps/frontend |
| apps/api | apps/backend（Hono on Lambda） |
| infra | apps/cdk |
| packages/core | packages/core（空の packages/shared を改名） |

## フェーズ（危険度の高い不明点から順に）
| ID | 内容 | 依存 | 状態 |
|---|---|---|---|
| P1 | packages/core：zod スキーマ、CoinGecko 応答 → TokenSnapshot、Personality、Mood の純粋関数と Vitest | なし | 完了（19テスト合格・型チェック通過） |
| P4 | packages/character：コンセプトシートの SVG パーツ移植と組み立て関数 | P1 の型名のみ | 着手（P1 と並行） |
| P2 | 実データ確認：実在の Solana 銘柄10個の応答を fixture として保存し、P1 の閾値を合わせる | P1、CoinGecko キーとネットワーク | 完了（10銘柄で閾値を調整） |
| P3 | apps/backend：`/scout`・`/health-check` を zod から OpenAPI 生成、フロント用クライアント生成 | P1 | 完了（backend 12 + openapi 2 テスト合格） |
| P5 | apps/frontend：ノベルゲーム風画面、Lism、推し登録（localStorage）、ポーリング、デモ再生モード | P3, P4 | ほぼ完了（画面・登録・ポーリング・デモ再生。ウォレットと売却は P6） |
| P6 | 売却：Wallet Adapter ＋ Jupiter Swap API（order → 署名 → execute） | P5 | 実装済み（本物の売却は未検証。JUPITER_API_KEY と、トークンを持つウォレットが必要） |
| P8 | apps/cdk：API Gateway ＋ Lambda ＋ SSM、Vercel 接続 | P3 | 実装済み（synth とテストまで。デプロイは未実施・要確認） |
| P9 | README（How CoinGecko / How Solana、.env.example、スクショ）、帰属表示、デモ動画 | 全部 | README・スクリーンショット・帰属表示は完了。デモ動画と提出が残り |
| P7 | Strands ＋ Bedrock の会話ストリーミング | P3 | 後回し候補 |

## 判断の記録
- 2026-12-10：Consumer Apps で出すので、会話エージェント（P7）は A・B が動いてから。Consumer Apps の審査は「初心者が手助けなしで使えるか」で、会話は主役ではない
- 2026-12-10：保有者の偏りは `/onchain/networks/solana/tokens/{address}/info` の `holders.distribution_percentage.top_10` で取れる（docs で確認、実データは P2 で確認）
- 2026-12-10：このセッションの実行環境から api.coingecko.com / api.geckoterminal.com / jup.ag には届かない。P2 と P6 の実通信はユーザーの手元か、許可ドメインの追加が必要
- 2026-12-10：P1 完了。10銘柄に当てると moody が6銘柄で 1.00 に張り付き、selfish はミームで 0〜0.26（top10 が 18〜36%）。閾値（`THRESHOLDS`）の調整は P2 の残り。QEPE・QNTS は top10 が null（保有者データなし）
- 2026-12-10：P2 完了。moody の24時間値動きを対数化（+3%〜+1000%）、selfish を top10 15〜50%、popular を出来高 $100k〜$10M に変更。10銘柄で moody 0.02〜1.00、selfish 0〜1.00 に散った。smug は24時間 +50% 以上、smile は +10% 以上。QEPE・QNTS は保有者データなしで selfish 0 のまま（画面では「データなし」と出す）
- 2026-12-10：P3 完了。`@hono/zod-openapi` で `/scout`・`/health-check`・`/health` を定義し、`pnpm --filter backend openapi` で `packages/openapi/openapi.json` を生成する。フロント用クライアントは OpenAPI Generator（Java 11 以上が要るが環境は Java 1.8）をやめ、openapi-typescript ＋ openapi-fetch にした。`pnpm --filter backend openapi` → `pnpm --filter openapi generate` で `packages/openapi/src/schema.d.ts` を作り、`createApiClient(baseUrl)` で使う。openapi-typescript は TS の JS API を使うため、packages/openapi だけ TypeScript 5.9 に固定している（リポジトリは TS 7）。実通信（CoinGecko 本物）はこの環境から届かないので、fake の fetcher で検証した
- 2026-12-10：P5 実装。`pnpm --filter backend dev` と `pnpm --filter frontend dev` でローカル起動（キー無しは fixture モード）。台詞は P7 まで `apps/frontend/src/lib/dialogue.ts` の定型文（性格・機嫌の数値から決まる）。推しは1体で、登録時の TokenSnapshot を基準に60秒ごとに体調確認。撤退の提案までは出るが、承認ボタンと売却は P6。フォントは Google Fonts の M PLUS Rounded 1c
- 2026-12-10：P6 実装。Jupiter Swap V2 は API キー必須なので、フロントから直接は呼ばず backend の `POST /sell/order`・`POST /sell/execute` で中継する（キーは `JUPITER_API_KEY`）。売る額はサーバー側で上限 $10、フロントは $3 固定。売る数量は core の `sellAmountRaw`（TokenSnapshot に `decimals` を追加）。ウォレットは skill の方針に従い wallet-adapter ではなく Wallet Standard を直接使う（署名だけ依頼し、送信は Jupiter の execute）。この環境では偽のウォレットで接続・承認・注文拒否の画面までを確認した。実際の取引は行っていない
- 2026-12-11：P8 実装。`apps/cdk` に API Gateway（REST、Lambda プロキシ）＋ Lambda（Node.js 22、ARM）。キーは CDK で作らず、デプロイ前に SSM Parameter Store の SecureString（`/oshi-scout/coingecko-api-key`、`/oshi-scout/jupiter-api-key`）を手で置き、Lambda がコールドスタートで読む。CORS は Lambda 側（Hono）で `https://*.vercel.app` を既定で許可（`-c allowedOrigins=...` で変更）。ステージに 5 rps / burst 10 の絞り。削除ポリシーは全て DESTROY、ログ1日。アカウント共通の CloudWatch ロールは作らない。`cdk synth --strict` は通過。実際のデプロイと、実環境での SSM 読み込みは未検証
- 2026-12-11：P9 の README を作成（英語。キー無しで3分で試せる手順、How CoinGecko / How Solana、スクリーンショット3枚、正直な未検証点）。残り：本物の mainnet 売却の確認、CDK の実デプロイ、Vercel 接続、デモ動画（3分以内）、Superteam Earn への提出
- 2026-12-11：日本語・英語の両対応（i18n）。core の API 応答から表示用の文字列（根拠のラベルと表示値、警告の文章）をなくし、数値と種別だけにした（`Evidence.values`、`Alert` は種別ごとの数値）。文言はフロントの辞書（`apps/frontend/src/i18n/messages.ts`、日本語が正本で英語は型でキーの過不足を防ぐ）と書式（Intl）で作る。言語は保存した選択、なければブラウザの第一言語（日本語以外は英語）。ライブラリは入れず自前（pluralize が要るのは「day/days」だけのため）。エラーは文言でなく種別で返し、UI が辞書から引く。キャラ SVG の aria-label は呼び出し側から渡す
- 2026-12-11：PWA 対応。`apps/frontend/public` にマニフェスト（standalone、192/512 と maskable の PNG）、`sw.js`（画面の骨組みだけをキャッシュ。インストール時に HTML から `/assets/*` を拾って保存、ナビゲーションはネットワーク優先でオフライン時は保存した画面、静的ファイルは保存を返しつつ裏で更新。別オリジンと GET 以外には触らない＝API・売却は対象外）。登録は本番ビルドのみ。`vercel.json` で sw.js を no-cache に。アイコンと 16:9 のカバー（1920x1080、docs/images/cover.png）は `pnpm --filter frontend assets` で、キャラの描画コードと保存済み実銘柄（LDR・TSLAx・TWO）から生成（resvg）。ロジックは Node 上で検証済み。実ブラウザでのインストールとオフライン起動は未確認（開発用の組み込みブラウザが Service Worker を登録できなかった）
- 2026-12-11：見た目をリッチに。WebGL の背景（`apps/frontend/src/gl`、素の WebGL＋1枚のフラグメントシェーダー、ライブラリなし）を立ち絵の後ろに敷く。色＝銘柄の色相、きらめきの量＝人気者、動きの速さ＝情緒不安定、不調でくすみ・暗くなり・きらめきが減り、critical は縁が鼓動、スカウト時は光の輪。データから値への変換は純粋関数（`params.ts`）でテスト。台詞は1文字ずつ出す（クリックで全部、読み上げには全文、言語切り替えでは打ち直さない）。立ち絵の登場・ポインタへの傾き・メーターの伸び・パネルの出現を追加。`prefers-reduced-motion` で静止、WebGL 非対応は CSS のグラデーションに戻る。フレームレートは未測定（組み込みブラウザが非表示だと間引かれるため）、CSS の reduced-motion は実 OS 設定で未確認
- 2026-12-11：WebGL をパネル内からページ全体の背景に変更（`PageBackdrop`、position: fixed の canvas）。立ち絵は背景の上に立ち、光と光の輪の中心は立ち絵の位置（`data-glow-anchor`）。銘柄・体調が変わっても値はなめらかに移る（`approach`、色相は近い向きにまわる、純粋関数でテスト）。シェーダーの光の輪が `pow(負の数, 2.0)`（GLSL で未定義、GPU によって NaN で白飛び）だったのを掛け算に修正。ヘッダーの操作はハンバーガーメニューにまとめた（言語、ソースコード、CoinGecko。検索は主役なのでヘッダーに残す）。PC はヘッダー右上、幅 40rem 以下は画面右下に固定してパネルは上に開く。外側クリックと Escape で閉じ、フォーカスはボタンに戻る。登録・デモ再生のボタンは流れの中心なので立ち絵の下に残した
- 2026-12-11：スマホ（幅 40rem 以下）では、検索バー（入力欄とスカウトのボタン）も画面下に固定し、右下のメニューのボタンの隣に置いた（親指が届く）。画面キーボードに隠れないよう、`visualViewport` から求めたキーボードの高さ（`keyboardInset`、純粋関数でテスト。ピンチ拡大中は 0）を CSS 変数 `--kb` に入れて持ち上げる。実機のキーボード（iOS・Android）での動きは未確認（組み込みブラウザには画面キーボードがない）\n- 2026-12-11：mainnet とテストネットの切り替え。テストネットは devnet（ウォレットや faucet が一般的に対応）。Jupiter は devnet で動かず、CoinGecko も mainnet のデータしかないので、devnet では『撤退の承認＝Memo を書くテスト取引』にした（何も売らない、画面のバナーで明示）。ウォレットに署名と送信を頼み（`solana:signAndSendTransaction`、`solana:devnet`）、blockhash は devnet RPC（`VITE_SOLANA_DEVNET_RPC`、既定は公開 RPC）から取る。取引は手で組み立て（`memoTx.ts`、base58 も自前）、`@solana/web3.js` v1 を基準（テスト専用の依存）に 1 バイトずつ一致を検証。選択は localStorage に保存、既定と壊れた値は mainnet。ネットワークを切り替えると撤退パネルの接続・結果は最初から。実 devnet への送信は未確認（偽ウォレットと偽 RPC で、署名前の取引・チェーン・リンクまで確認）
- 2026-12-11：CoinGecko のオンチェーン API が testnet / devnet を扱うかを実機で確認した。`GET /onchain/networks` は 222 ネットワークで、`dev|test` を含む ID は 0 件、Solana は `solana`（mainnet）のみ。よって相場データは常に mainnet、devnet では価格・プールを取れない（README の記述を推測から確認済みの事実に直した）
- 2026-12-11：Jupiter が devnet で使えるかを実機で確認した。Jupiter v6 のプログラム `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4` を `getAccountInfo` で見ると、mainnet は `executable: true`、devnet は `executable: false`（同じアドレスにただのアカウントがあるだけで、プログラムではない。devnet は誰でも任意のアドレスに SOL を送れるため）。API を使わず直接呼ぶ道もない。devnet で本物のスワップを試すなら Jupiter ではなく、devnet にプールがあるDEX（Orca / Raydium / Meteora など。devnet の対応は未確認）を直接呼ぶことになる。product-brief の『Jupiter は devnet にほぼ流動性がない』より強く、『プログラム自体がない』が正しい
- 2026-12-11：devnet の撤退を、Memo のテスト取引から、Orca のテスト用プールでの本物のスワップ（0.01 devnet SOL → devUSDC）に変更。実機で確認：Orca Whirlpool・Raydium（devnet 専用アドレス）・Meteora のプログラムは devnet で executable。Orca には SOL/devUSDC の初期化済みで流動性のあるプールが複数ある（tickSpacing 64 のものを使う、流動性最大を選ぶ `pickPool`）。`@orca-so/whirlpools` v8 ＋ `@solana/kit` v5 で `swapInstructions` を組み立て、署名者を所有者 1 人にするため SOL の包み方は `ata`。重い SDK は devnet で承認したときだけ動的に読み込む（別チャンク約 113 kB＋WASM 約 160 kB、通常の読み込みは増えない）。ブラウザ用に、Node の `Buffer`（`buffer` で補う）と `assert`（vite の alias で小さな部品に差し替え）が要った（本番ビルドをブラウザで動かして発覚。ビルド時の警告は `assert` だけで、`Buffer` は実行時に落ちて初めて分かった）。実 devnet でシミュレーション成功（`err: null`、`SwapV2` success、約 53.6k CU、0.01 SOL → 約 0.2243 devUSDC）。`pnpm --filter frontend probe:devnet` で、いつでも再確認できる。公開 devnet RPC は回数制限（429）があり、airdrop も廃止（410）。署名して送信した実取引は未確認。Memo の取引（`memoTx`）、`rpc.ts`、web3.js の基準用の依存は削除
- 2026-12-11：不調の条件に『登録時からの値下がり（price_drop）』を追加（10% で warning、20% で critical、登録時の価格が基準）。理由：売りの偏りの critical（売り80%以上かつ1時間で -10% 以下）は実データでまず同時に起きず、デモ再生に頼ると実データで撤退まで届く流れを見せられないため。実測（163銘柄、うち流動性 $10k 以上は 69 銘柄）：24時間前に登録していたら 8 銘柄が critical・5 が warning、1時間前なら critical 0・warning 7。つまり数時間から1日見守れば届く（数分では届かない）。core の detectAlerts に追加し、API・OpenAPI・日英の台詞・価格の表示（有効数字3桁）まで反映。境界テストで、ちょうど 10%・20% の下落が小数の誤差で取りこぼされる不具合を見つけ、流動性の判定も含めて許容（1e-9）を入れて直した。あわせて、README の節が3重に重複していた（以前の編集スクリプトの切り取りの終端が先頭側にあった）のを直した。デモ再生の3コマは変えていない（再生は、いつでも確実に撤退まで届く確認用）
- 2026-12-11：台詞を実際の動きに合わせた。『変わったことがあったらすぐ知らせるね』は、実際は 60 秒ごとのポーリング（ページを開いている間だけ、通知なし）なので言い過ぎだった。登録して実際に見守っているときだけ『1分ごとに様子を見てるね』と言い、登録していないとき・デモ再生中は見守りに触れない（`moodLines` の `watching`）。『すぐ』『right away』『real-time』が台詞に入らないことをテストで固定。README の Honest notes に、リアルタイムではないこと、CoinGecko の WebSocket（ベータ、有料プラン、OnchainPoolStats は取引の約7秒後に売買の集計を送る）の存在、使うならサーバー側の中継が要ること（キーはブラウザに置けず、Lambda は接続を保てない）を書いた。WebSocket 化は未着手
- 2026-12-11：ウォレットを最初からつないでおき、残高を見られるようにした。ヘッダーにウォレット表示（名前、アドレス、SOL 残高。押すと推しのトークンの数量、更新、切断）。初回は1回押して許可し、以降は名前だけを保存して、開いたときに確認なしでつなぎ直す（`standard:connect` の `silent`）。ウォレット側のアカウント切り替え・切断（`standard:events`）にも追従。残高は、mainnet はバックエンドの `GET /wallet/balance` が RPC を中継（公開の mainnet RPC は、ブラウザの Origin 付きだと 403 になるのを確認。Origin なしなら通る）、devnet はブラウザが公開 RPC を直接読む。撤退パネルは、承認の前に『売れる状態か』を伝える（mainnet：推しのトークンが売る額に足りるか、手数料用の SOL が約 0.003 以上あるか。devnet：約 0.02 SOL）。足りなければ承認を押せなくして理由を出し、残高を読めなかったときは押せる（取引の側で判定される）。RPC の応答の読み取りは core に純粋関数として置き、バックエンドとフロントで共有（形が違う応答は 0 にせず例外）。モックのウォレットで、接続・自動接続・devnet の実 RPC での残高・ウォレット側の切断・スマホ幅を確認。実際のウォレット（Phantom など）での署名、mainnet の実残高での『売れる状態』は未確認
