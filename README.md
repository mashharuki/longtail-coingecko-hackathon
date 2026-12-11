![Oshi Scout](docs/images/cover.png)

# 推しスカウト (Oshi Scout)

**Long Tail: a CoinGecko API Hackathon on Solana — Consumer Apps track.**

Type a long-tail Solana token (a small cap, a new pool, a tokenized stock) and a character appears. Her personality, outfit and mood come from the token's CoinGecko data, and the numbers behind every trait sit next to her. Register her as your 推し ("oshi", a favorite you root for). When the data turns bad, she tells you she is unwell and proposes to get out. **Nothing is sold until you approve it and sign it in your own wallet.**

Testnet mode (below): a real swap on devnet with test tokens, so the wallet and send flow can be tried for free.

![testnet mode](docs/images/04-testnet-mode.jpg)

The UI is available in **English and Japanese**. It follows your browser language, and the switch in the top right is remembered.

The point: you do not have to read a liquidity chart to see that a token is in trouble. You see that your oshi has a fever.

| Scout (shy: thin liquidity) | Scout (tokenized stock) | Retreat proposal (demo replay) |
|---|---|---|
| ![shy](docs/images/01-scout-shy.jpg) | ![stock](docs/images/02-scout-tokenized-stock.jpg) | ![retreat](docs/images/03-demo-retreat.jpg) |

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
2. Press 不調のデモを再生 to replay a deteriorating version of the same token (three frames, 5 seconds each). The screen says it is replay data. At the last frame she suggests a retreat.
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

| Trait | Drawn from | Look |
|---|---|---|
| 人見知り shy | Low liquidity (`$10k` = 1.0, `$10M` = 0) | Long bangs, averted eyes, hands clasped |
| わがまま selfish | Top-10 holder share (`15%` = 0, `50%` = 1) | Stern brows, tiny crown |
| 情緒不安定 moody | 1h and 24h price moves | Swaying ahoge, changing faces |
| 生まれたて newborn | Days since the pool was created (30+ days = 0) | Leaf hairpin |
| 人気者 popular | 24h volume (`$100k` = 0, `$10M` = 1) | Sparkles around her |

The category (meme, DeFi, stable, tokenized stock) picks the hairstyle and outfit. The profile card shows each number and the exact API field it came from, so every claim on screen is traceable to the data.

**Health checks** compare the current data with the snapshot taken when you registered her:

- Liquidity drain: down 30% is a warning, down 50% is critical.
- Heavy selling: 65%+ of the last hour's trades are sells while the price falls (critical at 80%+ and −10% in an hour). Ignored below 30 trades.

A critical alert makes her suggest a retreat. It is a suggestion; the user decides.

Attribution: every screen shows "Data provided by CoinGecko" linking to coingecko.com/en/api, and the API response carries an `attribution` field.

## How Solana is used

- **Wallet:** the app discovers wallets through [Wallet Standard](https://github.com/wallet-standard/wallet-standard) (no wallet-adapter). The user sees and approves every transaction in their own wallet.
- **Data:** all tokens are Solana tokens; CoinGecko network id `solana`.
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
2. Press 不調のデモを再生 to replay a deteriorating version of the same token (three frames, 5 seconds each). The screen says it is replay data. At the last frame she suggests a retreat.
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

| Trait | Drawn from | Look |
|---|---|---|
| 人見知り shy | Low liquidity (`$10k` = 1.0, `$10M` = 0) | Long bangs, averted eyes, hands clasped |
| わがまま selfish | Top-10 holder share (`15%` = 0, `50%` = 1) | Stern brows, tiny crown |
| 情緒不安定 moody | 1h and 24h price moves | Swaying ahoge, changing faces |
| 生まれたて newborn | Days since the pool was created (30+ days = 0) | Leaf hairpin |
| 人気者 popular | 24h volume (`$100k` = 0, `$10M` = 1) | Sparkles around her |

The category (meme, DeFi, stable, tokenized stock) picks the hairstyle and outfit. The profile card shows each number and the exact API field it came from, so every claim on screen is traceable to the data.

**Health checks** compare the current data with the snapshot taken when you registered her:

- Liquidity drain: down 30% is a warning, down 50% is critical.
- Heavy selling: 65%+ of the last hour's trades are sells while the price falls (critical at 80%+ and −10% in an hour). Ignored below 30 trades.

A critical alert makes her suggest a retreat. It is a suggestion; the user decides.

Attribution: every screen shows "Data provided by CoinGecko" linking to coingecko.com/en/api, and the API response carries an `attribution` field.

## How Solana is used

- **Wallet:** the app discovers wallets through [Wallet Standard](https://github.com/wallet-standard/wallet-standard) (no wallet-adapter). The user sees and approves every transaction in their own wallet.
- **Data:** all tokens are Solana tokens; CoinGecko network id `solana`.
- **Two networks, switched in the menu** (the choice is remembered; the default is mainnet):

| | Mainnet (default) | Testnet (devnet) |
|---|---|---|
| What "approve" does | A real sale: about $3 of the token into USDC via Jupiter Swap API V2 | A **test transaction**: a Memo saying the retreat was decided. Nothing is sold and no tokens move |
| Flow | `POST /sell/order` (backend → `GET /swap/v2/order`) → wallet signs (`solana:signTransaction`, `solana:mainnet`) → `POST /sell/execute` (backend → `POST /swap/v2/execute`) | Frontend builds a Memo transaction (blockhash from the devnet RPC) → wallet signs **and sends** (`solana:signAndSendTransaction`, `solana:devnet`) |
| Cost | The token, plus a Jupiter fee | A little devnet SOL for the fee (free from [faucet.solana.com](https://faucet.solana.com)) |
| Result link | Solscan | Solana Explorer (`?cluster=devnet`) |

  Why the testnet path does not swap: Jupiter is not on devnet (checked on 2026-12-11: `getAccountInfo` for the Jupiter v6 program `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4` returns `executable: true` on mainnet but `executable: false` on devnet, so there is no program to call, with or without the API), and CoinGecko has no testnet data (checked on 2026-12-11: `GET /onchain/networks` lists 222 networks, none of them a testnet or devnet, and `solana` is the only Solana one), so market data is always mainnet's. The testnet mode exists so the wallet connection, signing and sending can be tried at no cost. The screen says so in a banner. Set `VITE_SOLANA_DEVNET_RPC` to use a different devnet RPC (default `https://api.devnet.solana.com`).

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
2. Press 不調のデモを再生 to replay a deteriorating version of the same token (three frames, 5 seconds each). The screen says it is replay data. At the last frame she suggests a retreat.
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

| Trait | Drawn from | Look |
|---|---|---|
| 人見知り shy | Low liquidity (`$10k` = 1.0, `$10M` = 0) | Long bangs, averted eyes, hands clasped |
| わがまま selfish | Top-10 holder share (`15%` = 0, `50%` = 1) | Stern brows, tiny crown |
| 情緒不安定 moody | 1h and 24h price moves | Swaying ahoge, changing faces |
| 生まれたて newborn | Days since the pool was created (30+ days = 0) | Leaf hairpin |
| 人気者 popular | 24h volume (`$100k` = 0, `$10M` = 1) | Sparkles around her |

The category (meme, DeFi, stable, tokenized stock) picks the hairstyle and outfit. The profile card shows each number and the exact API field it came from, so every claim on screen is traceable to the data.

**Health checks** compare the current data with the snapshot taken when you registered her:

- Liquidity drain: down 30% is a warning, down 50% is critical.
- Heavy selling: 65%+ of the last hour's trades are sells while the price falls (critical at 80%+ and −10% in an hour). Ignored below 30 trades.

A critical alert makes her suggest a retreat. It is a suggestion; the user decides.

Attribution: every screen shows "Data provided by CoinGecko" linking to coingecko.com/en/api, and the API response carries an `attribution` field.

## How Solana is used

- **Wallet:** the app discovers wallets through [Wallet Standard](https://github.com/wallet-standard/wallet-standard) (no wallet-adapter) and asks the connected wallet to sign. The user sees and approves the transaction in their own wallet.
- **Selling:** Jupiter Swap API V2. `POST /sell/order` (backend → `GET /swap/v2/order`, token → USDC, sized from the CoinGecko price and decimals) → the wallet signs (`solana:signTransaction`, chain `solana:mainnet`) → `POST /sell/execute` (backend → `POST /swap/v2/execute`). The result links to the transaction on Solscan.
- **Data:** all tokens are Solana tokens; CoinGecko network id `solana`.

## Honest notes

- The **demo replay** is generated from the token's current data and is labeled as such on screen. It never pretends to be live data.
- Her **lines are templates** chosen from the numbers, written in both languages (see `apps/frontend/src/lib/dialogue.ts` and `apps/frontend/src/i18n/messages.ts`). The Strands/Bedrock conversation layer in the product brief is not built.
- The testnet (devnet) swap was built and **simulated on the real devnet** (no signing, no state change): the production build, running in a browser, built the transaction and devnet returned no error with Orca's `SwapV2` succeeding (0.01 SOL for about 0.2243 devUSDC). The screen flow was checked with a mock wallet. **A signed swap has not been sent to devnet by the author yet**, so try it with a wallet that has devnet SOL. `pnpm --filter frontend probe:devnet` repeats the simulation at any time.
- The sell path is covered by unit tests with a fake Jupiter and a fake wallet, and the screens were checked in a browser with a mock wallet. **A real mainnet sale has not been run by the author yet.** Try with a few dollars.
- The animation and the menu were checked in a browser (desktop and phone width, both languages, healthy / warning / critical; menu open, Escape and outside click). **Frame rate was not measured** (the development browser throttles animation frames), and the CSS `prefers-reduced-motion` rules were not checked against a real OS setting; the script side (typing, tilt, WebGL) was checked with a simulated setting.
- The service worker's logic is unit tested (offline open, install-time caching, API untouched, old cache cleanup). **Installing and the offline open have not yet been checked in a real browser by the author** (the built-in browser used for development could not register a service worker). Check Chrome DevTools > Application on the deployed site.
- Two of the ten fixtures (QEPE, QNTS) have no holder data from CoinGecko, so `selfish` shows 0 and the card says データなし.
- The character art is assembled from SVG parts (`packages/character`); the color comes from the token address, not from its logo.

## Repository layout

```
packages/core        zod schemas; TokenSnapshot -> Personality -> Mood (pure, tested); sell amount.
                     Returns numbers and kinds only, never display text, so any language can render it
packages/character   SVG parts and assembly from Personality + Mood
packages/openapi     OpenAPI spec generated from the zod schemas + typed client (openapi-fetch)
apps/backend         Hono API (/scout, /health-check, /sell/order, /sell/execute); Lambda handler
apps/frontend        Vite + React + Lism CSS; novel-game style screen, demo replay, wallet, i18n (ja/en)
apps/cdk             AWS CDK: API Gateway + Lambda, keys read from SSM Parameter Store
docs/                product brief and plan
scripts/             probe-coingecko.mjs saves fixtures from the live API
```

## Develop

```bash
pnpm check        # biome, knip, jscpd, typecheck, tests, build
pnpm test
pnpm --filter backend openapi && pnpm --filter openapi generate   # after changing API schemas
pnpm --filter frontend assets     # regenerate app icons and docs/images/cover.png from the character code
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

The CDK stack has been synthesized (`cdk synth --strict`) and unit tested, but not deployed by the author yet.
