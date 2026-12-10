# 推しスカウト：プロダクト概要

- 作成日：2026-12-10
- 状態：方向性は確定、実装は未着手
- 用途：実装リポジトリに `docs/product-brief.md` として置き、実装エージェントへの前提として渡す
- ハッカソン：Long Tail: a CoinGecko API Hackathon on Solana（Superteam Earn、提出締切 2026-12-15、結果発表 12-22）

## ハッカソンのルール（2026-12-10 時点で確認）
- 全体：https://superteam.fun/earn/hackathon/long-tail
- トラック（1プロジェクトは1トラックにだけ出せる）
  - AI Agents：https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data
  - Consumer Apps：https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data
  - Trading & Financial Markets：https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data
  - Analytics, Data & Media：https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data
  - Seeker Mobile Apps：https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data
- 出すトラック：**AI Agents を第一候補**（理由は下）。Consumer Apps が次点
- 必須条件（全トラック共通）
  - Solana 必須。Solana のオンチェーンデータを使うか、ユーザーが Solana ウォレットで署名・支払い・プログラム利用をすること
  - CoinGecko でのネットワーク ID は `solana`
  - CoinGecko API が製品の中核であること（他のデータとの併用は可）
  - 12/1 以降に作ったものであること
  - API キーをコミットしない。漏洩や結果の捏造は失格
- 審査基準（共通5軸）：有用性 / CoinGecko データの活用 / 実行性（README だけで審査員が動かせるか） / Solana 統合 / デザインとデモ（3分）
  - AI Agents 固有：自律的に信頼できる形で動くか、すべての数値をデータまでたどれるか（grounded）
  - Consumer Apps 固有：暗号資産に慣れていない人が手助けなしで使えるか
- 提出物
  - ライブアプリかデモのリンク、公開 GitHub リポジトリ
  - 3分以内のデモ動画（YouTube / Loom / X、リンクを知っていれば誰でも見られる設定）
  - README：セットアップ手順、キーを含まない `.env.example`、「How Coingecko API is used」節、「How Solana is used」節、スクリーンショットか GIF を2〜4枚
  - CoinGecko データを表示する箇所ごとに帰属表示（attribution guide に従う）
  - 資料やスライドはリポジトリ内に置く
- 対象外：動くものがないスライド・モック、CoinGecko に触れるだけで実際には使っていないもの、テンプレートや Builder Kit のレシピの見た目を変えただけのもの
- 日程：開発 12/1〜12/15、CoinGecko API アクセス申請フォームは 12/12 23:59 UTC まで、結果発表 12/22。提出締切の時刻はページに明記なし（「締切前に」とだけある）

### トラックの選び方
- AI Agents の例に「新規プールのスカウト」があり、推しスカウトとそのまま重なる。「数値をデータまでたどれること」も、性格の根拠の数値を必ず出す設計と合う
- ただし AI Agents では、キャラが飾りに見えると「エージェントが実際の仕事をしているか」で点を落とす。推しが自分で監視し、不調を判断して撤退を提案するところまでを、エージェントの仕事として見せる
- Consumer Apps なら「初心者が数字を読まずに危うさが分かる」が主役になる。どちらに出すかで、デモで強調する場面が変わる

## 一言で
ロングテール銘柄のデータから、性格・口調・機嫌が自動で決まるキャラを生み出し、推しとして見守れるようにする。推しの体調（データ）が悪くなったら、推しが撤退を提案し、ユーザーが承認したときだけ Solana 上で売却する。

## 解く問題
ロングテール銘柄（Solana の小型トークン、DEX プール、トークン化株式）は数が多すぎて、個人では状態を追いきれない。数字を読まないと危うさが分からず、気づいたときには流動性が消えていることがある。

## 先行例との違い
- 「キャラ育成×自動売買」は既出（Petfolio Guardian、MoonMate、waifu.ai など）。詳細は [01_新規性監査](./01_新規性監査_推し育成トレードbot.md)
- 暗号資産の擬人化も既出。コインムスメ（2025-12-26 終了）は主要銘柄を手描きでキャラ化し、能力値は固定だった
- こちらの差：**銘柄のイメージではなく、銘柄のデータがキャラを決める**
  1. データから自動生成するので、何千ものロングテール銘柄までキャラにできる
  2. 性格と機嫌がデータで変わる。データが変われば推しも変わる

## 作る体験
1. 銘柄名かコントラクトアドレスを入力する
2. CoinGecko のデータから性格パラメータが計算され、キャラが登場して自己紹介する。性格の根拠になった数値が横に並ぶ
3. 推しに登録する
4. データが悪化すると、推しが不調を訴えて撤退を提案する
5. ユーザーが承認すると Jupiter 経由で売却し、Tx を表示する

## 機能
### A. 推しスカウト
- 性格パラメータは5つ前後。例：流動性の浅さ→人見知り、保有者の偏り→わがまま、ボラティリティ→情緒不安定
- 台詞はエージェントが生成するが、性格は数値から決まる（LLM に性格を決めさせない）
- 性格と機嫌の計算は REST API ＋純粋関数で行い、毎回同じ入力なら同じ結果になるようにする。MCP は会話での深掘りに使う
- 根拠の数値を必ず画面に出す

### B. 推しの体調管理
- 不調の判定は1〜2種（例：流動性の急減、大口の売り）
- 撤退の提案 → ユーザー承認 → Jupiter で売却。全自動にはしない
- Solana mainnet で少額（数ドル相当）で動かす。Jupiter は devnet にほぼ流動性がなく、ほとんどのペアでルートが返らないため

## キャラデザイン（最重要）
このプロダクトの第一印象はキャラで決まる。「数字がキャラになる」の説得力も、キャラが可愛くないと出ない。

### 方向性
- デフォルメ寄りの 2.5〜3頭身。大きな目とハイライト、丸いシルエット、頬の赤み、やわらかい色付きの線（黒い主線は使わない）
- 全年齢向け。露出や性的な強調はしない
- 完全オリジナル。アイマス・シャニマス・ウマ娘など既存作品の画風やキャラに寄せない。トークンのロゴもそのまま描かない（色だけ借りる）

### 仕組み：パーツの組み合わせで自動生成する
何千もの銘柄を1体ずつ描くことはできないので、SVG のパーツを用意して、Personality と Mood から組み合わせる。土台（顔・体の形）は共通で、次を差し替える。
| パーツ | 種類の目安 | 何で決まるか |
|---|---|---|
| 髪型 | 6 | 銘柄のカテゴリ（ミーム、DeFi、ステーブル、トークン化株式 など） |
| 髪色・メインカラー | 連続値 | トークンのロゴやブランドの色から抽出した色相 |
| 目 | 5 | 性格（人見知りは伏し目がち、強気はつり目 など） |
| 服 | 4〜5 | カテゴリ（例：ミームはパーカー、DeFi はブレザー、トークン化株式はジャケット） |
| アクセサリー | 性格ごとに1つ | 下の表 |
| 表情 | 8 | Mood |

### 性格 → 見た目の対応
| 性格（データ） | 見た目 |
|---|---|
| 人見知り（流動性が浅い） | 前髪長め、目線をそらす、手を胸の前で握る |
| わがまま（保有者が偏っている） | ツンとした眉、小さな王冠のアクセ |
| 情緒不安定（ボラティリティが大きい） | アホ毛がよく揺れる、表情の切り替わりが多い |
| 生まれたて（プールができて日が浅い） | 若葉のヘアピン |
| 人気者（出来高が多い） | 周りに小さなキラキラ |

### 表情（Mood）
通常 / 笑顔 / 照れ / ドヤ顔 / 不安 / 涙目 / 体調不良（熱っぽい顔に冷却シート） / 眠そう。
待機中はまばたきと小さな呼吸の動き（CSS アニメーション）を入れて、止まった絵に見せない。

### 品質の確かめ方
- 実在する Solana の銘柄10個で生成し、10体が見分けられるか、どれも可愛いかを並べて確認する
- デモで使う銘柄は特に作り込む

### 今回の進め方（2026-12-10 決定）
- キャラの絵は、デザインキャンバスのコンセプトシート（SVG パーツ版）をそのまま使う：https://claude.ai/artifact/DprAsq8jR1TP1uWevNRtE7
  - 「基本キャラ（部品）」アートボードの SVG と、表情・性格パーツの切り替えロジックを `packages/character` に移植する
- 絵柄のブラッシュアップは締切後に回す。候補は VRoid Studio で3Dアニメ調モデルを作り three-vrm で表示する案（表情・色替え・揺れが標準で使える）

## 画面のスタイル
- 方向性：アイドル育成・ノベルゲーム風。中央に推しの立ち絵、下に台詞ウィンドウと名前プレート
- 性格の根拠の数値は「プロフィールカード」として立ち絵の横に出す（数値をデータまでたどれることを見せる場所）
- 色：パステルのピンク・ミント・ラベンダーを基調に、文字は濃紺。不調時は画面の色が少しくすむ
- フォント：丸ゴシック（M PLUS Rounded 1c か Zen Maru Gothic）
- Lism CSS はレイアウトと余白・文字サイズのトークンに使う。台詞ウィンドウやカードなどゲーム風の部品は Lism の `lism-custom` レイヤーに自前で書く

## データの形
```
TokenSnapshot  … CoinGecko から取った生の値（価格、流動性、出来高、保有者の偏り など）
  ↓ 純粋関数
Personality    … 性格パラメータ（銘柄ごとにほぼ固定、ゆっくり変わる）
  ↓ 純粋関数（直近の TokenSnapshot と比較）
Mood           … いまの機嫌・体調（不調なら撤退提案のトリガー）
```
変換はすべて純粋関数にしてテストする。

## 技術スタック
締切まで約5日なので決め打ちにする。変える場合は理由を残す。

### 全体
| 層 | 選択 | メモ |
|---|---|---|
| 言語・パッケージ | TypeScript、pnpm workspace のモノレポ | |
| 品質ツール | Biome（lint・format）、knip（未使用コード）、jscpd（重複コード） | CI とコミット前に回す |
| スキーマ | zod | API の入出力と TokenSnapshot / Personality / Mood の型の正本 |
| API 定義 | zod から OpenAPI を生成 → OpenAPI Generator でフロント用クライアントを生成 | 手書きの API クライアントを作らない |
| フロント | Vite ＋ React、スタイルは Lism CSS（下の「画面のスタイル」） | |
| API | API Gateway（REST API）＋ Lambda（Node.js） | |
| ストリーミング | 会話（推しの返答）だけ Lambda レスポンスストリーミング | API Gateway REST API は Lambda プロキシ統合でのストリーミングに対応（応答転送モードを STREAM、統合 URI は `response-streaming-invocations`）。Lambda 側は `awslambda.streamifyResponse()` で書く。CDK の L2 に設定項目がなければ L1 のプロパティ上書きで設定する |
| エージェント | Strands Agents TypeScript SDK（`@strands-agents/sdk`） | キャラごとに別プロセスにはせず、1つのエージェント生成関数に Personality / Mood を渡してキャラごとのインスタンスを作る |
| モデル | Amazon Bedrock の Amazon Nova 2 Lite（モデル ID `global.amazon.nova-2-lite-v1:0`） | モデル ID は環境変数で持つ。Bedrock コンソールでモデルアクセスを有効にしておく |
| エージェントのデータ源 | CoinGecko 公式 MCP サーバー（Pro：`https://mcp.pro-api.coingecko.com/mcp`） | 会話中の深掘り（「なんで元気ないの？」）に使い、答えに数値と出典を付けさせる |
| 市場データ（性格計算） | CoinGecko API（オンチェーン系、ネットワーク ID `solana`） | Lambda から呼ぶ。キーは SSM Parameter Store か Secrets Manager に置き、フロントには出さない |
| ウォレット | Solana Wallet Adapter（Phantom を想定） | |
| 売却 | Jupiter Swap API V2（`api.jup.ag/swap/v2`、order → ユーザー署名 → execute） | mainnet・少額。API キーが要るかは実装前に確認 |
| 保存 | DB なし。推し登録と前回の TokenSnapshot は localStorage | 監視はページを開いている間のポーリング |
| フロントのデプロイ | Vercel（`apps/web` を Vite のプロジェクトとして接続） | API の URL は Vercel の環境変数 `VITE_API_BASE_URL` で渡す。秘密の値は置かない（フロントに出るため） |
| バックエンドのインフラ | AWS CDK（TypeScript）で API Gateway・Lambda・SSM などを作る | API Gateway の CORS で Vercel のドメイン（本番とプレビュー）を許可する |
| テスト | Vitest（単体）、Playwright（E2E）、Postman コレクション ＋ newman（API） | Postman コレクションは OpenAPI から作る |

### CDK の方針（ハッカソン用）
- すべてのリソースの削除ポリシーは `RemovalPolicy.DESTROY`。S3 バケットを作る場合は `autoDeleteObjects: true`
- CloudWatch Logs の保持期間は最短（1日）
- `cdk destroy` 1回で全部消えること

### モノレポの構成（案）
```
apps/web        … Vite + React（画面、キャラ表示、ウォレット接続）
apps/api        … Lambda ハンドラ（スカウト、体調チェック、会話ストリーミング）
packages/core   … zod スキーマと TokenSnapshot → Personality → Mood の純粋関数
packages/agent  … Strands のエージェント生成、CoinGecko MCP 接続
packages/character … キャラのパーツ（SVG）と、Personality / Mood からの組み立て
infra           … AWS CDK（バックエンドのみ。フロントは Vercel）
```

### デモモード
3分のデモ中に本物のデータが都合よく悪化することはないので、過去のデータを再生して不調を起こすデモモードを用意する。画面には「デモ用の再生データ」と必ず表示し、本物のデータと混同させない。売却 Tx は本物の少額で行う。

## 最小版の範囲
- やる：A と B、デモで「入力 → キャラ登場 → 不調 → 承認 → 売却 Tx」が一続きで動くこと
- やらない：AI による一枚絵のキャラ画像生成（パーツの組み合わせで作る）、ユニット編成、ガチャ、トークン発行、全自動売買

## 制約
- CoinGecko API キーは SSM Parameter Store か Secrets Manager に置き、ローカルは `.env`（`.gitignore` に入れる）。コードやコミットに入れない
- どのエンドポイントで何が取れるかは、実装前に1銘柄で実際に確かめる（特に保有者の偏り）
- 他社 IP（アイマス、シャニマス、ウマ娘など）のキャラや画風は使わない。オリジナルキャラのみ

## 未確定
- 5トラックのうちどれに出すか、審査基準（ビルダーキットで確認する）
- 保有者の偏りが CoinGecko で取れるか。取れなければ別の値で「わがまま」を表す → おけ。それで行こう
- トークン化株式をデモに入れるか　→ 入れて 
- Jupiter Swap API V2 に API キーが必要か → SKILL入れたからそれで確認して多分必要
- 締切後：キャラの絵柄を作り直すか（VRoid 案など）→ 作り直さなくて結構です。
- 最終的に AI Agents と Consumer Apps のどちらに出すか → Consumer Appsで出そう