![Oshi Scout](docs/images/hero.jpg)

# 推しスカウト (Oshi Scout)

**Long Tail: a CoinGecko API Hackathon on Solana — Consumer Apps track.**

**Live app: https://longtail-coingecko-hackathon.vercel.app** (real CoinGecko data; no install or API key needed to look around)

Type a long-tail Solana token (a small cap, a new pool, a tokenized stock) and a character appears. Her personality, outfit and mood come from the token's CoinGecko data, and the numbers behind every trait sit next to her. Register her as your 推し ("oshi", a favorite you root for). When the data turns bad, she tells you she is unwell and proposes to get out. **Nothing is sold until you approve it and sign it in your own wallet.**

Testnet mode (switch it in the menu): a real swap on devnet with test tokens, so the wallet and send flow can be tried for free.

The UI is available in **English and Japanese**. It follows your browser language, and the switch in the top right is remembered.

The point: you do not have to read a liquidity chart to see that a token is in trouble. You see that your oshi has a fever.

| Scout (shy: thin liquidity) | Scout (tokenized stock, compared with the previous token) | Market replay (she gets worried; you decide) |
|---|---|---|
| ![shy](docs/images/01-scout-shy.jpg) | ![stock](docs/images/02-scout-tokenized-stock.jpg) | ![replay](docs/images/03-replay.jpg) |

## Motion (every effect is tied to the data)

- **Page background (WebGL):** one shader behind the whole page, and the character stands on it. Its color is the token's hue (the same hue as her hair), the sparkle count follows her *popular* score, and the flow speed follows her *moody* score. When she gets unwell the whole page desaturates, darkens and the sparkles fade; at critical the edges pulse slowly. Values glide to their new targets, so switching tokens or a health change fades instead of snapping. Scouting a token sends a ring of light out from the character.
- **Lines are typed out** one character at a time like a visual novel. Click the dialogue to show it all. Screen readers get the full text, and switching language never retypes it.
- Small things: she rises in when scouted, tilts slightly toward the pointer (not on touch), and the trait bars fill in.
- Respects `prefers-reduced-motion` (no typing, no tilt, one still frame instead of animation) and falls back to the plain CSS gradient when WebGL is unavailable. The animation pauses while the tab is hidden, and the canvas is capped at 1.25x pixel ratio.
- No graphics library: one fragment shader in `apps/frontend/src/gl`, and the data-to-parameter mapping and the easing are pure, tested functions (`params.ts`).

## Menu and phone layout

On desktop the header keeps the title and the token search, and everything else (language switch, source code, CoinGecko attribution) lives in a hamburger menu at the top right.

On a phone the controls move to the bottom of the screen, where a thumb reaches: the search bar is fixed at the bottom with the menu button at its right, and the menu panel opens upward. The bar lifts above the on-screen keyboard instead of hiding behind it. Click outside or press Escape to close the menu.

## Install as an app (PWA)

The web app is a PWA. Open the deployed site in Chrome, Edge or Safari and choose "Install app" / "Add to Home Screen". It opens full screen with its own icon. The screen itself (HTML, JS, CSS, icons) is cached, so the app opens offline; token data, health checks and sales always need the network and are never cached. The service worker only touches same-origin GET requests, so the API and wallet traffic never pass through it.

## Try it in 3 minutes (no API keys)

Requires Node `>=24.20` and pnpm `>=10.33`.

```bash
pnpm install
pnpm --filter backend dev     # API on http://localhost:8787
pnpm --filter frontend dev    # app on http://localhost:5173
```

Without a CoinGecko key the API answers from 10 real Solana tokens saved in `packages/core/test/fixtures/real` (the server prints "fixture モード"). Try `TSLAx`, `LDR`, `TWO`, `PINO`, `Punch`, `CLAUDIA`, `SI`, `TripleT`, `QEPE`, `QNTS`.

1. Enter a symbol and press スカウト. The character, her lines and a profile card appear.
2. Press 相場リプレイを始める (Start market replay) to practice with a simulated $100 position. At the warning, choose to wait, sell half, or sell everything. She responds to your choice. Reveal the next market move to see the result and save it to your local journal for that token.
3. 推しに登録 stores her in `localStorage`. While the page is open the app checks her health every 60 seconds against the data at registration time.

### With real data and real sales

```bash
cp .env.example .env          # then fill in COINGECKO_API_KEY and JUPITER_API_KEY
pnpm --filter backend dev     # reads ../../.env
```

- `COINGECKO_API_KEY`: a CoinGecko **Pro** API key (the onchain endpoints below). With it, any Solana token address or symbol works.
- `JUPITER_API_KEY`: from [developers.jup.ag](https://developers.jup.ag). Jupiter's Swap API requires a key, so the browser never calls Jupiter. The backend relays two calls.

The retreat panel needs a Solana wallet that supports Wallet Standard (Phantom etc.) holding the token. It sells about **$3** of the token into USDC on **Solana mainnet**. The server rejects anything above $10.

## How the CoinGecko API is used

CoinGecko is the only source of market data. Every trait is computed by pure functions in `packages/core` (same input, same output; an LLM never decides a personality). All values come from the Onchain endpoints on `https://pro-api.coingecko.com/api/v3/onchain`, network id `solana`:

| Endpoint | Used for |
|---|---|
| `GET /search/pools?network=solana&query=` | Resolve a symbol or name to a token address |
| `GET /networks/solana/tokens/{address}?include=top_pools` | Price, decimals, total liquidity (`total_reserve_in_usd`), 24h volume, price change (1h / 24h) and 1h buy/sell counts of the deepest pool, pool creation time |
| `GET /networks/solana/tokens/{address}/info` | Category, top-10 holder share (`holders.distribution_percentage.top_10`) |

| Trait | Drawn from |
|---|---|
| 人見知り shy | Low liquidity (`$10k` = 1.0, `$10M` = 0) |
| わがまま selfish | Top-10 holder share (`15%` = 0, `50%` = 1) |
| 情緒不安定 moody | 1h and 24h price moves |
| 生まれたて newborn | Days since the pool was created (30+ days = 0) |
| 人気者 popular | 24h volume (`$100k` = 0, `$10M` = 1) |

The traits appear as meters next to her, each with its evidence, and they shape what she says. Her look comes from the data too: the category (meme, DeFi, stable, tokenized stock, other) picks one of five painted character sheets, her mood picks one of nine expressions and poses on that sheet, and the token address adds a slight hue shift. The profile leads with liquidity, 24h price change, and top-10 wallet share. Scout a second token to compare these with the previous one. The character detail section shows the evidence behind each trait and its exact API field.

**Health checks** compare the current data with the snapshot taken when you registered her:

- **Liquidity drain:** down 30% is a warning, down 50% is critical.
- **Price drop since registration:** down 10% is a warning, down 20% is critical (a stop-loss style signal; long-tail tokens move enough for it to fire within hours).
- **Heavy selling:** 65%+ of the last hour's trades are sells while the price falls (critical at 80%+ and −10% in an hour). Ignored below 30 trades.

A critical alert makes her suggest a retreat. It is a suggestion; the user decides.

Attribution: every screen shows "Data provided by CoinGecko" linking to coingecko.com/en/api, and the API response carries an `attribution` field.

## How Solana is used

- **Wallet:** the app discovers wallets through [Wallet Standard](https://github.com/wallet-standard/wallet-standard) (no wallet-adapter). The user sees and approves every transaction in their own wallet.
- **Data:** all tokens are Solana tokens; CoinGecko network id `solana`.
- **Connected from the start, with a balance:** a wallet chip in the header shows the wallet, its address and its SOL balance; click it for the oshi token's amount, refresh and disconnect. The first time, you press "Connect wallet" once (a browser cannot connect a wallet by itself). After that the app remembers only the wallet's **name** (never the address or any key) and reconnects silently when the page opens (`standard:connect` with `silent: true`), and follows account switches and disconnects made in the wallet (`standard:events`).
- **Balance:** on mainnet the backend relays `GET /wallet/balance` to a Solana RPC (`SOLANA_RPC_URL`, default the public endpoint), because the public mainnet RPC answers browser requests with 403 (checked 2026-12-11; the same call without an `Origin` header works). On devnet the browser reads the devnet RPC directly (CORS is open). Both read SOL plus one token: the oshi token on mainnet, devUSDC on devnet. The retreat panel tells you, before you approve, whether you can trade: on mainnet whether you hold enough of the oshi token for the sale and about 0.003 SOL for fees and the USDC account; on devnet whether you have about 0.02 SOL. If it is not enough, the approve button stays disabled and says why; if the balance could not be read, you can still approve and the transaction decides.
- **Buy and sell from any profile (mainnet):** every token profile has an always-visible **Trade** panel with a Buy / Sell switch. Both go through Jupiter Swap API V2 and the wallet signs every transaction; nothing is sent without that approval.
  - **Buy:** pay with SOL or USDC (up to 0.5 SOL or 25 USDC per trade; the backend enforces the limit). Type an amount and press **Buy**: `POST /buy/order` (backend → `GET /swap/v2/order` with `outputMint` set to the token) returns a quote that is shown **before signing**: what you receive, the minimum received after slippage, the price impact (a warning appears above 3%) and the max slippage. The quote is valid for 20 seconds. Then the wallet signs (`solana:signTransaction`, `solana:mainnet`) and the same `POST /sell/execute` submits it. The success message links to Solscan. Failures use plain messages (no route, not enough balance, quote expired, signature rejected, Jupiter error code).
  - **Sell:** the existing sale (about $3 of the token into USDC), now reachable from the same panel at any time, not only when a retreat is suggested.
  - **Wallet not connected:** pressing **Buy** asks you to choose a wallet to connect.
  - **Demo mode (no API keys):** `GET /health` returns `swap: false` when the server has no `JUPITER_API_KEY`. The panel still shows the buttons but disables them with a "disabled in the demo" note. On devnet they are disabled too (Jupiter is mainnet only); use the test swap there.
  - Example transactions: [Buy TX](https://solscan.io/tx/42DBVhUGM5GdEJFPwmhHstFqZEXiy8GcyzmgBvYMmbvoeXzc6GfUunxWf68m5txafWiVDbUQ3SqhgfBvQYavEM9s) (mainnet, 2026-12-15: 0.0999 USDC for 65.85 PINO; Jupiter routed it through DFlow) · [Sell TX](https://solscan.io/tx/36noLMptYYm4h1D5o3HxpACBEsSeX88VgF9hg6ZH8QuVH9tRmBHGUXmiNc4o7d5Y3NRQPwezYvWPSRyZNmdXFBj5) (mainnet, 2026-12-15, finalized, sold with the amount input)
- **Two networks, switched in the menu** (the choice is remembered; the default is mainnet):

| | Mainnet (default) | Testnet (devnet) |
|---|---|---|
| What "approve" does | A real sale: about $3 of the token into USDC via Jupiter Swap API V2 | A **real swap on devnet with test tokens**: 0.01 devnet SOL into devUSDC on Orca's test pool (a stand-in for the token, which does not exist on devnet) |
| Flow | `POST /sell/order` (backend → `GET /swap/v2/order`) → wallet signs (`solana:signTransaction`, `solana:mainnet`) → `POST /sell/execute` (backend → `POST /swap/v2/execute`) | Frontend builds the Orca Whirlpool swap with `@orca-so/whirlpools` (pool and tick data read from the devnet RPC, loaded only when you approve) → wallet signs **and sends** (`solana:signAndSendTransaction`, `solana:devnet`) |
| Cost | The token, plus a Jupiter fee | About 0.02 devnet SOL (the 0.01 swapped, the rest for fees and the two token accounts). Free from [faucet.solana.com](https://faucet.solana.com) |
| Result link | Solscan | Solana Explorer (`?cluster=devnet`) |

  Why the testnet path uses Orca and not Jupiter, checked on 2026-12-11:
  - **Jupiter is not on devnet.** `getAccountInfo` for the Jupiter v6 program `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4` returns `executable: true` on mainnet but `executable: false` on devnet, so there is no program to call, with or without the API.
  - **Orca, Raydium and Meteora are on devnet.** Their programs are executable on devnet (Orca Whirlpool `whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc` has the same address on both networks; Raydium uses separate devnet addresses). Orca has initialized SOL/devUSDC pools with liquidity, which is what the app swaps through.
  - **CoinGecko has no testnet data.** `GET /onchain/networks` lists 222 networks, none of them a testnet or devnet, and `solana` is the only Solana one. So market data is always mainnet's, in both modes.

  The screen says so in a banner. Set `VITE_SOLANA_DEVNET_RPC` to use a different devnet RPC: the public one (`https://api.devnet.solana.com`) rate-limits (HTTP 429) and its airdrop is gone, so use the faucet site for devnet SOL.

## Honest notes

- **Balances come from a public RPC.** It rate-limits, so the balance is read when you connect, when you switch network or token, every 60 seconds, and after a trade. The 0.003 SOL figure is a rough guide, not a quote. Set `SOLANA_RPC_URL` on the backend (and `VITE_SOLANA_DEVNET_RPC` on the frontend) for a private RPC.
- **Watching is not real time.** The open page checks a registered oshi every 60 seconds. Optional Web Push runs a separate check every minute on the server, including while the app is closed. CoinGecko’s data and push delivery can add delay. Her lines say "I'll keep checking every minute", not "right away". CoinGecko does offer a WebSocket (beta, paid plans, e.g. `OnchainPoolStats` pushes rolling buy/sell stats about 7 seconds after a swap); using it would need a server-side relay, because the key cannot sit in the browser and Lambda cannot hold a connection.
- The **market replay** uses a fictional price path starting from the token’s snapshot. Completed replays for each token alternate between a decline and a recovery, independently of the choice. It assumes trades at the replay price and excludes fees and slippage. The features in this mode use simulated positions and local storage.
- In the **market replay**, Bedrock writes her immediate reply using her personality scores, the current choice, and the last recorded choice for that token. Other lines and the fallback reply use Japanese and English templates. For local testing, set `BEDROCK_MODEL_ID=global.amazon.nova-2-lite-v1:0` and `AWS_REGION=ap-northeast-1` in `.env` and run the backend with AWS credentials allowed to invoke that profile. The CDK stack sets the model and grants Lambda invocation access to that profile. Wallet addresses, simulated prices, and outcomes stay out of the dialogue request.
- The testnet (devnet) swap was built and **simulated on the real devnet** (no signing, no state change): the production build, running in a browser, built the transaction and devnet returned no error with Orca's `SwapV2` succeeding (0.01 SOL for about 0.2243 devUSDC). The screen flow was checked with a mock wallet. **A signed swap has not been sent to devnet by the author yet**, so try it with a wallet that has devnet SOL. `pnpm --filter frontend probe:devnet` repeats the simulation at any time.
- The sell path is covered by unit tests with a fake Jupiter and a fake wallet, and the screens were checked in a browser with a mock wallet. **A real mainnet sale was sent by the author on 2026-12-15 and finalized** (see the Sell TX link above; the amount was typed in, not the old fixed $3). Try with a small amount.
- The buy path is covered by unit tests (amount parsing and limits, readiness, quote validation, the `/buy/order` route with a fake Jupiter). **A real mainnet purchase was sent by the author on 2026-12-15** ([Solscan](https://solscan.io/tx/42DBVhUGM5GdEJFPwmhHstFqZEXiy8GcyzmgBvYMmbvoeXzc6GfUunxWf68m5txafWiVDbUQ3SqhgfBvQYavEM9s): 0.0999 USDC for 65.85 PINO, finalized). Before that, a live quote was fetched from Jupiter through `POST /buy/order` (0.01 SOL for TSLAx, without signing): `priceImpact` (percent), `otherAmountThreshold` (minimum received) and `slippageBps` came back as documented in the [Jupiter order API reference](https://developers.jup.ag/docs/api-reference/swap/order.md).
- The animation and the menu were checked in a browser (desktop and phone width, both languages, healthy / warning / critical; menu open, Escape and outside click). **Frame rate was not measured** (the development browser throttles animation frames), and the CSS `prefers-reduced-motion` rules were not checked against a real OS setting; the script side (typing, tilt, WebGL) was checked with a simulated setting.
- The service worker's logic is unit tested (offline open, install-time caching, API untouched, old cache cleanup). **Installing and the offline open have not yet been checked in a real browser by the author** (the built-in browser used for development could not register a service worker). Check Chrome DevTools > Application on the deployed site.
- **Reachability on real data** (measured on 2026-12-11 over 163 live Solana tokens from CoinGecko's trending, new and top pools, 69 of them with at least $10k of liquidity): the *heavy selling* signal reached critical for none of them (it needs 80% sells and a 10% drop within one hour), and the other warnings were rare. The *price drop* signal would have reached critical for 8 of the 69 if registered 24 hours earlier (0 if registered 1 hour earlier), so it needs hours of watching, not minutes. The market replay lets you practice the decision immediately in a simulated position. `node --env-file=.env scripts/scan-unwell.mts` lists tokens in a warning state right now.
- Two of the ten fixtures (QEPE, QNTS) have no holder data from CoinGecko, so `selfish` shows 0 and the card says データなし.
- The character art is a set of painted sprite sheets in `apps/frontend/public` (`idol-<category>.webp`, nine frames each); the hue shift comes from the token address, not from its logo. If an image fails to load, the app falls back to the SVG character built in `packages/character`.

## Web Push for watched tokens

Register an oshi and choose **Turn on notifications** in the profile. On iOS/iPadOS 16.4 or newer, open the app from its Home Screen installation before enabling notifications. The backend checks for **healthy → warning** and **warning → critical**. Existing alerts and a direct healthy → critical jump do not send a notification. An illness only sends each escalation once and resets after recovery. Replay never triggers push. Tap a notification to open the token profile and see the reason and time recorded when it was sent.

The AWS stack adds the watch table and the one-minute EventBridge Scheduler job only when Web Push is configured:

1. Generate a VAPID pair with `pnpm --filter backend exec web-push generate-vapid-keys`. Keep the pair for this environment.
2. Store the private key as an SSM **SecureString** at `/oshi-scout/web-push-private-key`. Use the stack’s parameter prefix if changed. The existing CoinGecko key must also work.
3. Pass the public key and a contact address as CDK context when synthesizing or deploying the stack. For example, from `apps/cdk`, use `pnpm exec cdk synth -c webPushPublicKey=PUBLIC_KEY -c webPushSubject=mailto:push@example.org`. Build the backend first. Never put the private key in CDK context or frontend configuration.
4. Point the HTTPS frontend at the deployed API. With a supported browser, register a token, enable notifications, and verify delivery from a device with the app closed.

## Repository layout

```
packages/core        zod schemas; TokenSnapshot -> Personality -> Mood (pure, tested); sell amount.
                     Returns numbers and kinds only, never display text, so any language can render it
packages/character   SVG fallback character, assembled from Personality + Mood (used when the painted art fails to load)
packages/openapi     OpenAPI spec generated from the zod schemas + typed client (openapi-fetch)
apps/backend         Hono API (/scout, /health-check, /sell/order, /sell/execute); Lambda handler
apps/frontend        Vite + React + Lism CSS; novel-game style screen, demo replay, wallet, i18n (ja/en)
apps/cdk             AWS CDK: API Gateway + Lambda, keys read from SSM Parameter Store
docs/                product brief and plan
scripts/             probe-coingecko.mjs saves fixtures from the live API; scan-unwell.mts lists tokens in a warning state
```

## Develop

```bash
pnpm check        # biome, knip, jscpd, typecheck, tests, build
pnpm test
pnpm --filter backend openapi && pnpm --filter openapi generate   # after changing API schemas
pnpm --filter frontend assets     # regenerate app icons and docs/images/cover.png from the SVG character code
node --env-file=.env scripts/scan-unwell.mts   # list live Solana tokens in a warning/critical state (to try the retreat panel on real data)
pnpm --filter frontend probe:devnet   # build the devnet test swap and simulate it on the real devnet (no signing, no sending)
```

## Deploy

Backend (AWS CDK). Everything is `DESTROY` and logs live one day, so `cdk destroy` removes it all.

```bash
aws ssm put-parameter --name /oshi-scout/coingecko-api-key --type SecureString --value '...'
aws ssm put-parameter --name /oshi-scout/jupiter-api-key   --type SecureString --value '...'
pnpm --filter backend build
cd apps/cdk && pnpm exec cdk deploy -c allowedOrigins=https://your-app.vercel.app,https://*.vercel.app
```

The `ApiUrl` output is the API base URL. Keys are read by the Lambda from SSM on cold start and are never in the template or the frontend bundle.

Frontend (Vercel): import the repo, set the project root to `apps/frontend` with "include source files outside of the Root Directory", and set `VITE_API_BASE_URL` to the `ApiUrl` output.

The CDK stack is synthesized (`cdk synth --strict`) and unit tested. The live app above runs against a deployed backend: it serves live CoinGecko data and Bedrock replies in the market replay.
