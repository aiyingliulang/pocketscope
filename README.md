# PocketScope

PocketScope is a native Android market companion for the Long Tail Seeker Mobile Apps track. It brings CoinGecko market data, on-device price alerts, and Solana Mobile wallet approval into one Android app.

## Try it on Android

[Download PocketScope.apk](https://github.com/aiyingliulang/pocketscope/releases/download/judges-20261214/PocketScope.apk) · [SHA-256](https://github.com/aiyingliulang/pocketscope/releases/download/judges-20261214/PocketScope.apk.sha256) · [Download the captioned demo](https://github.com/aiyingliulang/pocketscope/releases/download/judges-20261214/PocketScope.mp4)

This standalone, debug-signed review build runs on ARM64 phones and x86_64 emulators. Its [Tokyo proxy](https://solscope.aiyingliulang.com/pocketscope/health) uses CoinGecko’s public API without a key. Public rate limits apply. If an earlier review APK has a different signing certificate, use a fresh emulator or back up any local data before uninstalling it.

1. Install the APK and a devnet-compatible Android wallet. For the emulator, install Solana Mobile’s [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases/download/%40solana-mobile%2Fwallet-adapter-mobile%402.3.0/fakewallet-v1-release.apk). Use disposable test accounts. Fake Wallet shows **Verification failed** for the review app’s identity during authorization. The later **Signature verified** result checks the wallet’s signed message. Use this build only for devnet testing.
2. Open **Wallet → Connect wallet** and approve. Tap **Sign message**, approve again and look for **Signature verified**.
3. Open **Markets → Bitcoin** and add it to the watchlist. Reopen Bitcoin from **Watchlist**, set a USD target and allow notifications. Check **Alerts** for the direction and active target.
4. Tap **Check prices now** to request an updated quote. The alert fires on a newer qualifying sample. Android may defer background checks.

| Markets | Bitcoin | Wallet proof | Active alert |
|---|---|---|---|
| ![Top 100](docs/markets.png) | ![One-day chart](docs/detail.png) | ![Verified devnet signature](docs/proof.png) | ![Saved USD target](docs/alert.png) |

Captured on Android 15 with live data from CoinGecko and Solana Mobile’s Fake Wallet. The demo labels its separate notification test with simulated prices.

## What you can do

- Browse the top 100 assets by market cap in USD. Movers ranks up to 25 gainers and losers within that universe.
- Open a token for a 24-hour CoinGecko price chart, market cap, daily high and daily low.
- Set a USD target on a token page. PocketScope chooses the upward or downward threshold from the current quote. Alerts are one-shot and live on the device.
- Connect a compatible Android wallet using Mobile Wallet Adapter on Solana devnet. Approve **Sign message** in the wallet. PocketScope verifies the returned bytes with Ed25519 against the displayed address. Signing is off-chain and needs no SOL.
- Save tokens to a local watchlist scoped to the connected Solana address. The app labels a saved quote when the asset falls outside the latest market list.

## How CoinGecko API is used

Markets and Movers use CoinGecko market caps and 24-hour changes. Token details combine CoinGecko’s coin data and one-day price series. Alerts query timestamped USD prices in batches through the same proxy. The app links **Data by CoinGecko** to CoinGecko.

## How Solana Mobile is used

The app uses the official template’s Mobile Wallet Adapter provider. The wallet authorizes a Solana devnet session, the app displays the selected account, and the wallet signs a message that the app independently verifies with Ed25519. The selected address identifies the local watchlist.

## Configure a proxy

Node.js 22 or newer. The proxy has no npm runtime dependencies.

```sh
# Local development and health check
node server/index.mjs
curl -f http://127.0.0.1:8787/health
```

Set `COINGECKO_API_KEY` only in the **proxy process environment**. Set `COINGECKO_API_PLAN` to `pro` for a paid key or `demo` for the demo API. Without a key, the proxy uses the public API for local development. Run it behind an HTTPS reverse proxy. Defaults are `HOST=127.0.0.1` and `PORT=8787`. Bind it locally, preserve paths through the reverse proxy, and apply a per-client request limit at the edge. The local environment file can be loaded with `node --env-file=.env.server server/index.mjs`.

The JSON routes are `GET /coins/markets`, `GET /coins/{id}`, `GET /coins/{id}/market_chart`, and `GET /simple/price?ids=bitcoin,solana`. Artwork is served through the proxy's restricted image route. Successful reads are cached in memory for 60 seconds, identical requests in flight share an upstream call, and errors are returned without upstream credentials or response bodies.

## Android builds

```sh
npm ci
npm run typecheck
npm run lint
npm test

# With a configured Android SDK and a connected emulator or device
adb reverse tcp:8787 tcp:8787
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8787 npm run android
```

The app defaults to a placeholder HTTPS URL when the proxy URL is unset. Set `EXPO_PUBLIC_API_BASE_URL` in an app-only `.env.local` or in the build environment. Android HTTP access is enabled during prebuild for a loopback/emulator proxy configuration. Re-run prebuild after changing between HTTP loopback and HTTPS.

GitHub Actions runs Expo prebuild and Gradle on Ubuntu, then uploads **pocketscope-android-apk** with a standalone ARM64 and x86_64 APK and its SHA-256. The APK uses debug signing for review. Set the public Actions repository variable `POCKETSCOPE_API_BASE_URL` to the deployed HTTPS endpoint, or enter `api_base_url` when running the workflow manually. Push a `v*` tag or turn on `publish_release` in a manual run to attach both files to a draft release.

To test wallet approval, use a compatible Android wallet or install Solana Mobile’s official test wallet with `npx solana-mobile@0.6.0 device install fakewallet`. Open **Wallet → Connect wallet**, approve, and select **Sign message**. Approve again and look for **Signature verified**. The Fake Wallet is for testing and manages its own disposable accounts. For repeatable QA, run the Actions workflow with `emulator_proxy` enabled. It installs both apps, uses deterministic prices from a local proxy, and saves emulator evidence.

## Price alert timing

During active use PocketScope checks once a minute and when the app returns to the foreground. You can also trigger a check from Alerts. In the background Expo Background Task uses Android WorkManager, whose shortest requested interval is 15 minutes. Android may defer checks for network, Doze, OEM battery policy, or other constraints, and force-stopping the app suspends checks until you re-open it. Notifications need Android permission. CoinGecko sampling and the proxy cache add latency, and a move that reverses between samples can be missed. Alerts are generated locally when a sample reaches the target.

## Sources

Built from the official Solana Mobile CLI’s Expo Kit Wallet template. [Template source](https://github.com/solana-foundation/templates/tree/1ae9e2312b3f8f92113e51bf112aa54060a081a4/mobile/expo-kit-wallet).

[CoinGecko API documentation](https://docs.coingecko.com/reference/coins-markets), [Mobile Wallet Adapter development setup](https://docs.solanamobile.com/get-started/development-setup), [Expo Background Task](https://docs.expo.dev/versions/latest/sdk/background-task/).
