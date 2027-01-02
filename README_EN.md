<p align="center">
  <img src="docs/design/logo/note-logo-icon.svg" width="88" height="88" alt="note">
</p>

<h1 align="center">note.</h1>

<p align="center">
  <strong>A quiet sheet of paper, big enough for every thought.</strong><br>
  A local-first, single-account, BYOC (bring your own cloud) card-note app and knowledge base.<br>
  Everything is written to your device first, so capture, search and review work fully offline; when you need multiple devices, deploy it to your own free Cloudflare account.
</p>

<p align="center">
  <a href="https://note-site-13x.pages.dev/"><strong>Visit the website</strong></a>
  &nbsp;·&nbsp;
  <a href="https://note.quiet-b42a0e04.workers.dev">Open note online</a><br>
  <a href="https://github.com/iamnowhere001/note/releases/tag/v0.2.4"><strong>Download v0.2.4</strong></a>
</p>

<p align="center">
  <sub>macOS · Windows · Android · Web&nbsp;｜&nbsp;No sign-up required&nbsp;｜&nbsp;<a href="README.md">中文</a></sub>
</p>

> **Not a second brain. A desk you actually want to come back to.**
>
> Open it, and there is a blank page waiting for your pen.

## Five moments on one sheet of paper

Capture → Find → Look → Write → Keep. Not five parallel features, but one complete loop. All screenshots below come from the real app with fixed demo data.

### 01 Capture · Open it and there's a blank page

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-capture">
    <img src="docs/design/readme/hero.webp" width="560" alt="note home: the composer at the top and three cards written today">
  </a>
</p>

No category to pick first, no waiting for the network. Open it and just write — `⌘Enter` saves. On desktop, press `⌘⇧Space` (`Ctrl+Shift+Space` on Windows) to summon the quick-capture window from anywhere; on mobile, tap the bottom dock to open the composer and keep writing one card after another. Write offline as usual; once you're online, sync catches up in the background.

### 02 Find · If you can recall it, you've really saved it

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-find">
    <img src="docs/design/readme/search.webp" width="560" alt="note search overlay: searching for a term matches three notes with highlighted keywords">
  </a>
</p>

Even one or two Chinese characters are enough to find a note, with pinyin and initials supported too, and knowledge-base documents show up in the same search box. Conditions like `#tag`, `has:`, `is:` and `after:` let you look for old thoughts the way you'd ask yourself a question; a multi-level tag tree, topic views and card associations bring old notes back into view.

### 03 Look · What you've written comes back to you

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-look">
    <img src="docs/design/readme/map.webp" width="560" alt="note cognitive map: reading, product, investing and life highlands light up on an ink-contour terrain">
  </a>
</p>

Daily review, weekly review, random walk, cognitive map, thinking tools and stats turn scattered cards into a way back. The Desk Note on the home page, the Question Mailbox on the review page, On This Day and time capsules are there too. Everything is computed on-device and can be switched off with one toggle.

### 04 Write · From a single card to a full article

<p align="center">
  <a href="https://note-site-13x.pages.dev/#chapter-write">
    <img src="docs/design/readme/doc.webp" width="560" alt="note knowledge-base document page: table of contents on the left and card references in the article body">
  </a>
</p>

A knowledge base and Markdown documents with WYSIWYG and source modes. Documents can quote cards and cards can mention documents (`doc:` backlinks, excerpt-to-card, start a document from a card), sharing one search, sync and backup pipeline; slash commands, focus / typewriter modes, local version history and bulk Markdown import are included, and a blank document can start from four templates: decision record, reading notes, project retro and weekly journal.

### 05 Keep · Your data travels your own way

```text
This device  →  Local SQLite / OPFS  ⇢ Optional sync ⇢  Your Cloudflare Worker + D1  →  Another device
```

Everything is written to your device first; for multiple devices, deploy it to your own free Cloudflare account (Worker + D1, no R2, no credit card). There is no note account and no server holding your notes for you. Conflicts keep both copies, you can export JSON / ZIP (Markdown + images + manifest, knowledge base and documents included) at any time, and you can import flomo backups too; learning and review progress only travels with exports and backups, never through sync.

**AI is optional, not the engine.** Off by default; it only runs after you explicitly configure an OpenAI-compatible model under Settings › AI. You can keep several model profiles and switch between them, and estimate this month's usage with your own unit prices. It sends only the smallest nearby snippet of the current card, caches results on-device only, and keeps the server completely free of AI.

## Getting started

### Website

**Link: [note-site-13x.pages.dev](https://note-site-13x.pages.dev/)**

The official introduction, full demos of the five moments, downloads and FAQ all live on this page; the site loads no third-party scripts, sets no cookies, and collects no reading behavior.

### Try it online (Web)

**Link: [note.quiet-b42a0e04.workers.dev](https://note.quiet-b42a0e04.workers.dev)**

- This is a public instance the project deployed on its own free Cloudflare account (Worker + D1, no R2 / credit card): open it to use the web app with nothing to install.
- You can install it as a standalone app (PWA): supported browsers offer an "Install" button under Settings › General › Install to home screen, while iOS / macOS Safari and in-app browsers show step-by-step guidance instead. The installed app does not share local data with your browser, so export everything under Settings › Import & Export first and import it after installing.
- The instance is the deployer's personal single-account server: visitors can open the page and write locally, but only the account the deployer initialized can sign in to sync. note offers no registration and no hosted service; for your own server, see "Self-hosting and multi-device sync" below.
- `*.workers.dev` may be unstable from mainland China; you can bind your own domain (steps and notes in [`docs/deploy.md`](docs/deploy.md), in Chinese).

### Download (macOS / Windows / Android · v0.2.4)

- **macOS (Apple Silicon)**: download `note-0.2.4-macos-arm64.dmg` and `note-0.2.4-macos-arm64.dmg.sha256` from [Releases · v0.2.4](https://github.com/iamnowhere001/note/releases/tag/v0.2.4), run `shasum -a 256 -c note-0.2.4-macos-arm64.dmg.sha256` in the downloads folder to verify, then drag `Note.app` into Applications. The app is ad-hoc signed and not notarized; if Gatekeeper blocks the first launch: right-click → Open, or go to System Settings → Privacy & Security → Open Anyway; alternatively run `xattr -dr com.apple.quarantine /Applications/Note.app`.
- **Windows (x64, Windows 10 or later)**: download `note-0.2.4-windows-x64-setup.exe` and `note-0.2.4-windows-x64-setup.exe.sha256` from the same release, verify and run the installer (no admin rights required). PowerShell check: `(Get-FileHash .\note-0.2.4-windows-x64-setup.exe -Algorithm SHA256).Hash` against the hash in `Get-Content .\note-0.2.4-windows-x64-setup.exe.sha256`. The installer is unsigned; if SmartScreen blocks the first run, click "More info → Run anyway". ARM devices run it via x64 emulation; the installer adds WebView2 automatically when missing; uninstalling keeps your local data.
- **Android (arm64-v8a, Android 8 or later, Xiaomi / HyperOS and other Chinese ROMs)**: download `Note_0.2.4_arm64-v8a.apk` and `SHA256SUMS.txt` from the same release, check the hash and install it directly (no app store). The first install asks you to allow "Install unknown apps" for the browser / file manager; if HyperOS "Pure Mode" is on, turn it off or choose "Install anyway", then confirm "Continue installing" if prompted. Later versions install over the existing app and keep local data (same signing key + higher versionCode). To sync and receive reminders reliably in the background, set Note's battery saver to "No restrictions" and allow autostart in Settings → Apps → Note (optional). The phone app also accepts text shared from WeChat / browsers (opening the composer pre-filled), offers long-press shortcuts (Write a note / Daily review / Random walk) and a daily-review system notification; new versions are announced under About and downloaded through the system browser.

Full changelog: [`CHANGELOG.md`](CHANGELOG.md) (in Chinese). Not ready to install yet? Open the [online instance](https://note.quiet-b42a0e04.workers.dev), self-host to your own Cloudflare account as described below, or [run it locally](#local-development).

## Self-hosting and multi-device sync (BYOC)

note has exactly one sync option: your own server. There is no note account to register and no hosted service — your files only pass through your own Cloudflare account. Attachments and backups are stored in chunks inside D1, so no R2, no Workers Paid plan and no credit card is needed. For detailed steps, upgrades, rollbacks and troubleshooting see [`docs/deploy.md`](docs/deploy.md); for letting an agent deploy or upgrade for you see [`docs/AGENT-INSTALL.md`](docs/AGENT-INSTALL.md) and [`docs/AGENT-UPGRADE.md`](docs/AGENT-UPGRADE.md) (both in Chinese).

**Option 1: Deploy to Cloudflare (about a minute)**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)

1. Click the button to deploy. The deploy page asks for no secrets and does not bind R2 or a credit card.
2. Open the assigned Workers URL (an uninitialized instance lands on the single `/setup` page), enter an email and a password (at least 12 characters; an optional setup token can be left blank if you didn't set one for the Deploy button) to create the first account.
3. Other devices: sign in at the same URL, or on a connected device go to Settings → Sync → Add device to generate a one-time pairing link (valid for 10 minutes, single use) and open or paste it on the new device.

The desktop app can also deploy in one click using a Cloudflare API token (Settings → Sync).

**Option 2: One command**

```bash
pnpm selfhost           # sign in to Cloudflare → create D1 → migrate → write secrets → build → deploy (idempotent, no R2/credit card)
pnpm selfhost:doctor    # self-check: login / config / resources / migrations / secrets / health
pnpm selfhost:upgrade   # upgrade: record a D1 Time Travel rollback point → run only new migrations → redeploy
pnpm recovery:owner     # forgot password: clear credentials and revoke all sessions, then open /setup to reset
```

`SETUP_TOKEN` and `wrangler.selfhost.toml` are written only on your machine and are gitignored. After deploying, open the Worker domain and finish setup on the `/setup` page with an email and password (+ optional setup token); passwords are salted and hashed by the Worker with PBKDF2-SHA256 (100,000 iterations), never stored in plain text. Sign in to the same account on multiple devices, or join with a one-time pairing link, to sync (protocol v3: initial snapshot, batch limits dictated by the server — measured on the free tier at push 2 / pull 30 items — with automatic halving backoff on failure; maintenance runs via a Cloudflare Cron every 10 minutes). After upgrading from protocol 2, run `pnpm recovery:owner` and reset the password via `/setup`.

**Desktop remote sync**: the desktop app starts in local mode. Go to Settings → Sync → turn on cloud sync → deploy in one click with a Cloudflare token, or paste a pairing link / enter your own server address → test and continue → sign in or initialize to switch to that server's local database; the first connection merges and uploads any cards you already wrote in local mode; "Disconnect and switch back to local mode" deletes nothing.

## Local development

Requirements: Node ≥ 24, pnpm 12.

```bash
pnpm install
pnpm dev                       # start Web (Vite :5173) and local Worker (wrangler :8787) together
pnpm dev:web                   # Web client only (Vite :5173, proxies /api → 127.0.0.1:8787)
pnpm dev:worker                # local Worker only (wrangler dev, local D1 emulation)
pnpm desktop:dev               # desktop app (Tauri)
pnpm --filter @note/site dev   # preview the website locally (Astro, :4321)
pnpm verify                    # pre-commit quality gate: guards + all tests + coverage + build + budgets + doc facts
pnpm verify:full               # full gate before merge/release: verify + Playwright E2E (with axe / visual)
```

While developing, open <strong>http://localhost:5173</strong> (source changes hot-reload through Vite; keep one 5173 tab per browser, extra tabs will show "another tab is using local data…"). <strong>http://localhost:8787</strong> serves the `apps/web/dist` produced by the last `pnpm build` via wrangler — it is only for API integration and self-hosting flows, so source changes appear there only after a rebuild.

It works without any server: the web app persists with sqlite-wasm + OPFS (falls back to localStorage with an explicit notice when OPFS is unavailable), the desktop app uses local SQLite; sync status sits next to the brand in the sidebar (hover for the hint, click to open sync settings), while on mobile it shows in the top bar — tap it to open sync settings, or pull down at the top of the note list to sync now. The website is a standalone static site (`apps/site`, Astro, zero runtime dependencies).

## Common commands

| Scenario                          | Command                                                           | Notes                                                                                                                                                                                                                               |
| --------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quick local check                 | `pnpm check`                                                      | Typecheck + unit tests for every package (failures only)                                                                                                                                                                            |
| Full pre-commit verification      | `pnpm verify`                                                     | Pre-commit bar: guards + all tests + coverage + build + budgets + doc facts                                                                                                                                                         |
| Full gate before merge / release  | `pnpm verify:full`                                                | `verify` + Playwright E2E (with axe / visual snapshots); included in releases by default                                                                                                                                            |
| Integration / contract tests only | `pnpm test:sync` · `pnpm test:contract`                           | Sync convergence integration / LocalDb TS+WASM and Rust contracts                                                                                                                                                                   |
| End-to-end tests                  | `pnpm test:e2e`                                                   | Playwright critical paths / accessibility / visual snapshots / benchmarks                                                                                                                                                           |
| Release                           | `pnpm release <version>`                                          | Version bump / CHANGELOG / verify / deploy / commit / tag / desktop build / GitHub Release (`--dry-run` previews, see [`docs/release.md`](docs/release.md))                                                                         |
| Build desktop installers          | `pnpm desktop:release`                                            | macOS release `.app` + `.dmg` + `.sha256` + `latest.json` (`--publish` also publishes the GitHub Release); Windows installers are built and uploaded by the GitHub Actions Windows runner, see [`docs/release.md`](docs/release.md) |
| Build Android APK                 | `pnpm --filter @note/mobile run android:build`                    | Signed release APK (arm64-v8a; needs JDK 17+, Android SDK / NDK and `~/.tauri/note-android.properties`); CI is `.github/workflows/android.yml`, triggered by the `android` stage of `pnpm release`                                  |
| Website preview / build           | `pnpm --filter @note/site dev` · `pnpm --filter @note/site build` | Astro static site, with budget / link / CSP self-checks at build time                                                                                                                                                               |
| Refresh the self-host bundle      | `pnpm selfhost:bundle`                                            | Regenerate the standalone `deploy/` bundle                                                                                                                                                                                          |
| Close a task card                 | `pnpm close-card <card-id>`                                       | Footer note + index status + CHANGELOG Unreleased                                                                                                                                                                                   |
| Screenshot check                  | `pnpm screenshot [scenes…]`                                       | headless Chromium screenshots to `.screenshots/latest/` (light / dark / mobile; `--out` changes the directory)                                                                                                                      |

All scripts (including sub-packages and standalone guards) are listed in [`docs/commands.md`](docs/commands.md) (in Chinese).

## Project status

Shipped so far: Web (installable as a PWA), macOS / Windows desktop apps, the Android app (direct APK install with share target, shortcuts, daily-review notification and About-page update notice), BYOC self-hosted sync (protocol v3), knowledge-base documents, optional AI features (multiple model profiles and usage estimates), thinking tools, the review loop, and the [note. website](https://note-site-13x.pages.dev/).

Still to be verified in real environments (does not affect local use):

- Real Cloudflare free-tier CPU / D1 measurements, R2 restore drills, 7-day network observation from mainland China (tables in [`docs/reports/M5.md`](docs/reports/M5.md) and [`docs/reports/M0.md`](docs/reports/M0.md));
- Apple signing / notarization (pending decision, see [`docs/release.md`](docs/release.md)); desktop in-app updates are already wired up on macOS and Windows (auto-check on launch → in-app download and verification → restart to update, see [ADR-0019](docs/adr/0019-macos-in-app-update.md));
- Firefox / real Safari 17 OPFS checks and touch-device checks.

Roadmap and priorities live in [`docs/ROADMAP.md`](docs/ROADMAP.md), task-card status in [`docs/tasks/README.md`](docs/tasks/README.md), and design principles and visual guidelines in [`docs/design/visual-system.md`](docs/design/visual-system.md) (all in Chinese).

## Documentation

- **First time in the repo**: architecture overview and code map → [`docs/architecture/overview.md`](docs/architecture/overview.md)
- **Website**: design and page structure → [`docs/archive/official-site.md`](docs/archive/official-site.md) (source in `apps/site`)
- **Command reference**: every script and guard → [`docs/commands.md`](docs/commands.md)
- **Deployment and release**: deploy to your own Cloudflare → [`docs/deploy.md`](docs/deploy.md) · agent deploy/upgrade → [`docs/AGENT-INSTALL.md`](docs/AGENT-INSTALL.md), [`docs/AGENT-UPGRADE.md`](docs/AGENT-UPGRADE.md) · release and signing → [`docs/release.md`](docs/release.md)
- **Product and technical spec**: main document → [`docs/spec/Note-产品与技术方案-v3.0.md`](docs/spec/Note-产品与技术方案-v3.0.md) (look up chapters via [`docs/spec-index.md`](docs/spec-index.md))
- **Doc index**: ADRs, experience invariants, task cards, roadmap → [`docs/README.md`](docs/README.md)
- **Contributing and conventions**: contribution guide → [`CONTRIBUTING.md`](CONTRIBUTING.md) · security policy → [`SECURITY.md`](SECURITY.md) · changelog → [`CHANGELOG.md`](CHANGELOG.md) · agent collaboration rules → [`AGENTS.md`](AGENTS.md) (written for coding agents, also a quick way for humans to grasp the repo's constraints)

The project docs are written in Chinese; the English README mirrors the main README, and issues or questions in English are welcome.

## License

Source is public; the license will be finalized and a `LICENSE` file added before the first public release. Until then, please do not redistribute.
