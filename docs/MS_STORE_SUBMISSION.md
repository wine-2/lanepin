# Microsoft Store Submission Package — LanePin v0.4.1

> Copy-paste ready submission package for Microsoft Partner Center (Store Policy v7.20 compliant).
> Verified 100% against the actual **LanePin v0.4.1** codebase (`src/`, `src-tauri/`, `Cargo.toml`, `tauri.conf.json`) and overnight Store/Riot research (`2026-12-08`).
>
> **Primary Store package type:** **MSIX (`0.4.1.0`)** via Desktop Bridge (`EntryPoint="Windows.FullTrustApplication"`, `rescap:runFullTrust`), uploaded **unsigned** to Partner Center so Microsoft Store signs the package (zero SmartScreen warning for Store users, automatic Store updates, clean package uninstall).
> GitHub Releases continues to distribute the x64 NSIS installer separately.

---

## 1. Product Identity & Package Configuration

| Field | Value |
|---|---|
| Reserved product name | `LanePin` |
| MSIX `Identity Version` | `0.4.1.0` *(4-part version; 4th digit **must** be `0`)* |
| `MinVersion` | `10.0.19041.0` *(Windows 10 version 2004 / build 19041+ and Windows 11)* |
| Architecture | `x64` |
| App identifier | `com.lanepin.app` |
| Category | Utilities & tools *(secondary: Productivity)* |
| Price | Free (no in-app purchases, no subscriptions, no ads) |
| Age rating (IARC) | No user-to-user communication, no purchases, no shared user-generated content, no location access, no personal data collection |
| **Privacy policy URL** *(mandatory §10.5.1)* | `https://wine-2.github.io/lanepin/privacy.html` |
| Website URL | `https://wine-2.github.io/lanepin/` |
| Support URL | `https://wine-2.github.io/lanepin/support.html` |
| Support email | `kukubb13251@gmail.com` |
| Terms of Service URL | `https://wine-2.github.io/lanepin/terms.html` |
| Copyright | `© 2026 wine-2` |
| Languages | English (`en-US`), Japanese (`ja-JP`) |
| Restricted capability | `runFullTrust` *(see §4)* |
| Built-in auto-updater | **None** (`tauri-plugin-updater` is not included; Store handles all updates) |

> **Individual developer account reminder (§10.14):** Register via `https://storedeveloper.microsoft.com` (free individual flow) using legal personal name matching government ID, and avoid corporate-sounding publisher display names. Ensure `Package.appxmanifest` `Identity Name`, `Publisher`, and `PublisherDisplayName` match Partner Center verbatim, and replace all default Tauri/winapp icons to pass WACK Branding validation.

---

## 2. Store Listing — English (`en-US`)

### Product Title
`LanePin — Matchup Notes Overlay`
*(Alternate short title: `LanePin` — never use "Official" or Riot trademarks as the brand prefix.)*

### Short Description
Your own League of Legends matchup and champion notes in a lightweight click-through overlay. No ads, no Overwolf, no login, 100% local storage.

### Description *(§10.2.4 dependency notice placed in opening paragraph)*

```text
Requires League of Legends (Riot Games) installed and an active match for optional live matchup detection. Manual notes and Demo mode work without the game running. Microsoft Edge WebView2 Runtime is required.

LanePin is a lightweight Windows companion for League of Legends players who keep their own matchup notes. Organize notes in three color-coded slots and view the right matchup in a compact, click-through overlay—stored strictly on your PC.

WHY LANEPIN
• No ads — no banners, no paywalls, and no sponsor pop-ups.
• No Overwolf required — standalone native desktop app (Rust / Tauri 2 + WebView2).
• No background video or bandwidth drain — zero telemetry and zero external servers.
• Nothing pops up mid-game — displays only text you wrote (or a public sheet you imported). Never shows match-triggered coaching alerts or enemy cooldown timers.

KEY FEATURES (v0.4.1)
• Three color-coded note slots — Matchup note (Gold: you vs opponent), Enemy Counterplay (Rose: shared whenever you face that champion), and My Champion (Blue: shared across all games on your pick). Free text with line breaks and an optional 3-line template.
• Click-through transparent overlay — defaults to the right-middle edge of your primary display (clear of Practice Tool, scoreboard, minimap, and chat) and automatically turns translucent when no notes exist for the current match.
• Built-in 3-step guide & Demo mode — includes a visual Borderless setup guide and Demo mode so you can test the overlay and post-game prompt without launching the game.
• Inline editing & 1-click lane swap — unlock the overlay to edit notes in place, adjust opacity, move/resize, or switch among the 5 enemy champions on lane swaps.
• Display presets — Standard (Always On, 3-slot compact), Minimal (Show on Keypress, matchup only), and Detailed (Always On, all 3 slots expanded).
• Public Google Sheet (CSV) & JSON note packs — optionally import a public sheet you have permission to use with column preview (read-only, with author and patch labels), or export/import your own notes as JSON. Nothing is bundled.
• Post-game one-line note — when a match ends, record one takeaway for that matchup directly to your local file.
• Automatic live matchup detection — reads Riot Games' official, read-only Live Client Data API on your own PC (127.0.0.1:2999). Optional pick-screen detection is disabled by default and opt-in in Settings.

SYSTEM & DISPLAY REQUIREMENTS
• 64-bit Windows 10 (build 19041+) or Windows 11 (recommended)
• Microsoft Edge WebView2 Runtime
• Set League of Legends Video Mode to Borderless or Windowed (exclusive fullscreen hides desktop overlays by Windows design). Second monitors are also supported.

PRIVATE AND LOCAL
• No account, no login, no ads, no analytics, no telemetry.
• All notes and settings are saved locally as JSON inside the app's local data folder.
• No game memory reading, no DLL injection, no DirectX hooks, no game-file modifications, and no input automation.

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

LanePin was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.
```

### What's New in This Version (`0.4.1`)
`v0.4.1 — Modern Hextech Deep Navy UI with 3 semantic color anchors, automatic right-middle overlay placement, auto-translucent empty-note overlay, built-in 3-step setup guide, and Conflict-Avoid shortcut keyset (Ctrl+Alt+1/2/3).`

### Product Features *(max 20)*
- Three color-coded note slots: Matchup (Gold), Enemy Counterplay (Rose), My Champion (Blue)
- Click-through transparent overlay placed along the right-middle edge by default
- Auto-translucent overlay when no notes are saved for the current matchup
- Built-in 3-step first-run guide (Borderless setup, 3 slots, shortcuts)
- Demo mode to test overlay and post-game prompt without launching League of Legends
- Edit notes, adjust opacity, and switch lane-swap opponents directly on the overlay
- Three display presets: Standard, Minimal, Detailed (Always On / Show on Keypress)
- Instant Japanese (Hiragana/Katakana) and English champion search
- Read-only public Google Sheet (CSV) importer with column mapping preview
- Local JSON note pack export and import
- Post-game one-line note prompt saved locally
- Automatic matchup detection via Riot's official local Live Client Data API (127.0.0.1:2999)
- Optional pick-screen auto-detection (disabled by default, read-only local)
- No ads, no Overwolf, no account, no telemetry, 100% local JSON storage

### Search Terms *(max 7)*
1. `League of Legends notes`
2. `matchup notes`
3. `LoL overlay`
4. `lightweight overlay`
5. `game notes`
6. `champion notes`
7. `local notes`

---

## 3. Store Listing — Japanese (`ja-JP`)

### 製品名
`LanePin — 対面メモ オーバーレイ`

### 短い説明
League of Legends の対面メモ・敵対策・自分チャンプメモを3色で整理し、軽量なクリック透過オーバーレイに表示。広告なし・Overwolf不要・ログイン不要・完全ローカル保存。

### 説明 *(§10.2.4 依存関係開示を冒頭に明記)*

```text
試合中の自動対面検出には League of Legends（Riot Games）のインストールおよび試合の開始が必要です。手動でのメモ作成・閲覧およびデモ表示はゲーム未起動でも動作します。Microsoft Edge WebView2 Runtime が必要です。

LanePin は、自分の対面メモを書きためている League of Legends プレイヤー向けの軽量 Windows アプリです。対面メモ・敵対策・自分チャンプの3枠を3色アンカーで整理し、試合中はクリック透過のコンパクトなオーバーレイに自動表示します。データはすべてお使いの PC 内に保存されます。

LanePin の特徴
・広告ゼロ — バナー広告、有料課金、クライアント内のスポンサー表示は一切ありません。
・Overwolf 不要 — Rust（Tauri 2）+ Microsoft WebView2 で動く単体デスクトップアプリです。
・常駐負荷・動画広告なし — バックグラウンド通信や解析テレメトリは一切ありません。
・試合中の邪魔な通知なし — 表示するのはあなたが書いたメモ（または取り込んだ公開シート）だけ。自動助言や敵スキルタイマーは搭載していません。

主な機能（v0.4.1）
・3色アンカーの3枠メモ — 対面メモ（ゴールド）、敵対策共通メモ（ローズ）、自分チャンプ共通メモ（ブルー）。改行自由、3行テンプレート挿入対応。
・右中段の初期配置 ＆ 未登録時の自動半透明 — プラクティスツール・スコアボード・ミニマップ・チャットを避けて配置し、メモ未登録の試合では自動で半透明になります。
・3ステップ初回ガイド ＆ デモ表示 — ボーダーレス設定の図解ガイドを内蔵。LoL を起動せずにオーバーレイと試合後メモを試せるデモ表示も搭載。
・オーバーレイ上で直接編集 ＆ 1クリック対面切替 — ロック解除でメモ追記、不透明度調整、レーンスワップ時の敵チャンプ切替、移動・リサイズが可能。
・表示プリセット — 標準（常時表示・3枠コンパクト）、最小（キー押下時のみ・対面のみ）、詳細（常時表示・3枠すべて）。
・公開 Google スプレッドシート（CSV）＆ JSON パック — 利用許可のある公開シートを列マッピング付きで閲覧専用インポート可能。自分のメモも JSON で書き出し・取り込みできます。
・試合後の1行メモ — 試合終了時の小さな入力欄から学びを1行追記し、次回へ反映。
・自動対面検出 — PC 内で動く Riot 公式・読み取り専用の Live Client Data API（127.0.0.1:2999）を使用。任意のピック画面自動読み取りは初期設定オフ（設定から任意で有効化）。

動作要件・画面設定
・64-bit Windows 10（build 19041 以降）または Windows 11（推奨）
・Microsoft Edge WebView2 Runtime
・LoL のビデオ設定を「ボーダーレス」または「ウィンドウ」にしてください（排他フルスクリーンでは Windows の仕様上オーバーレイが前面に出ません）。セカンドモニターにも対応。

プライバシーと安全性
・アカウント登録・ログイン・広告・アクセス解析・外部送信はありません。
・メモと設定は PC 内の専用データフォルダに JSON ファイルとしてのみ保存されます。
・ゲームメモリの読み取り、DLL 注入、DirectX フック、ゲームファイル改変、操作自動化は一切行いません。

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

LanePin was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.
```

### このバージョンの新機能 (`0.4.1`)
`v0.4.1 — モダン・ヘクステック濃紺UIと3色アンカー、右中段の初期配置、メモ未登録時の自動半透明、3ステップ初回ガイド、競合回避ショートカット（Ctrl+Alt+1/2/3）を搭載しました。`

### 検索キーワード *(最大7)*
1. `LoL メモ`
2. `対面メモ`
3. `League of Legends`
4. `オーバーレイ`
5. `軽量`
6. `チャンピオン メモ`
7. `ゲームメモ`

---

## 4. `runFullTrust` Justification (Partner Center → Submission Options → Restricted Capabilities)

> Paste this verbatim into the `runFullTrust` explanation box when submitting the MSIX package.

```text
LanePin is a desktop application built with Tauri 2 (Rust + Microsoft Edge WebView2) and packaged as MSIX via the Desktop Bridge. Like other Win32 desktop apps, its main executable runs as a full-trust process (EntryPoint="Windows.FullTrustApplication"), which requires the runFullTrust capability. It cannot run inside an AppContainer.

Why full trust is required:
1. Win32 + WebView2 host: The main binary is a Win32 executable that hosts Microsoft Edge WebView2 and manages multiple native desktop windows (main editor, transparent overlay, and post-game quick note). These Win32 windowing APIs are not available in an AppContainer.
2. Click-through transparent overlay: The overlay window stays on top of a Borderless game window and ignores mouse input when locked so clicks pass through cleanly to the game underneath (standard Win32 window styles: WS_EX_LAYERED, WS_EX_TRANSPARENT, WS_EX_TOPMOST).
3. Localhost loopback game data (read-only): While a League of Legends match is running, the game client itself exposes Riot Games' official, documented local HTTPS API on the user's own PC (https://127.0.0.1:2999/liveclientdata/allgamedata). AppContainer isolation blocks loopback access by default. LanePin sends read-only GET requests solely to this local endpoint (~every 2.5 s) to display the matching matchup note and detect match end.
   (If the user explicitly opts in under Settings—disabled by default—LanePin also sends read-only GET requests to the local League Client's champion select endpoint on 127.0.0.1:<port>/lol-champ-select/v1/session using the client's local lockfile to read only visible champion IDs and lane position; all player identifiers are discarded immediately.)
   [NOTE TO PUBLISHER BEFORE SUBMITTING: Delete the parenthetical above if LCU is feature-flagged off in the Store build.]
4. Standard global hotkeys (optional): Up to three user-configurable shortcuts (default Ctrl+Shift+1 / 2 / 3) are registered independently through the standard Windows hotkey API (RegisterHotKey). No low-level keyboard hook (WH_KEYBOARD_LL) is used.

What the app does NOT do:
- It does not read or write the memory of any other process, inject DLLs or code, hook DirectX or any graphics API, or modify game files.
- It does not install drivers, background services, or secondary software, and does not enable auto-start by default.
- It does not collect personal data, require an account or login, display ads, or send telemetry/analytics to any server.
- It never records keystrokes or intercepts input.
- It has no built-in auto-updater; all updates are delivered strictly through the Microsoft Store.
- All user notes (lanepin-data.json) and size-capped local diagnostic logs (lanepin.log, max 512 KiB, no player identifiers) stay inside the app's MSIX package data folder and are cleanly removed when the user uninstalls the app.

Loopback TLS handling:
- Only the dedicated local loopback HTTP client (strictly hardcoded to 127.0.0.1) handles Riot's local self-signed/Riot-root HTTPS certificate. [Update to note Riot root certificate pinning (riotgames.pem) once the MSIX TLS PR is merged.]
- External user-entered public Google Sheet / CSV URLs use a completely separate HTTP client with full strict TLS certificate validation that enforces HTTPS and rejects all localhost/loopback addresses.
- LanePin never modifies the Windows certificate store.
```

---

## 5. Notes for Certification (Partner Center → Submission Options)

> Paste this verbatim into **"Notes for certification"**. Replace `<DEMO_VIDEO_URL>` with a short unlisted video URL showing LanePin running alongside a live match before submission.

```text
LanePin requires League of Legends (Riot Games) to detect live matches automatically, and Microsoft Edge WebView2 Runtime to render its UI. No account or test credentials are needed.

HOW TO TEST WITHOUT LEAGUE OF LEGENDS (~1 minute):
1. Launch LanePin. On first run, a 3-step onboarding guide appears (Borderless setup, 3 note slots, shortcuts). You can step through it or click Skip, and reopen it anytime via the "Guide" button (JP: "使い方") in the header.
2. In the top header, click the "Demo" button (JP: "デモ表示") — or open Settings > "Demo" and click "Demo". This loads a bundled simulated match (default: Renekton vs Sett) and opens the transparent overlay window.
3. Click "Edit Mode" / press Ctrl+Shift+2 to unlock the overlay: you can switch among the 5 simulated enemy champions, type into the note, adjust opacity, move/resize the window, and lock it again to return to click-through.
4. Open the "Settings" tab to test Display Presets (Standard / Minimal / Detailed), Opacity slider, Shortcut keysets (Standard / Avoid Conflicts), and view the Riot Games disclaimer under "About".
5. Click "End Demo" (JP: "デモ終了") in the header to trigger the post-game one-line note prompt.

Live match video demonstration: <DEMO_VIDEO_URL>

NETWORK ACTIVITY SUMMARY:
- Localhost only: https://127.0.0.1:2999/liveclientdata/allgamedata (Riot Games official Live Client Data API, read-only GET while a match is running).
- Optional localhost only (OFF by default): https://127.0.0.1:<port>/lol-champ-select/v1/session — never contacted unless the user explicitly enables "Champ Select auto-detection" in Settings.
- External internet (user-initiated only): HTTPS GET strictly to a public Google Sheet / CSV URL only when the user pastes a URL and clicks Import/Refresh in the Sheets tab.
- Zero Riot Web API calls, zero Data Dragon runtime calls (champion list is bundled statically), zero telemetry/analytics, zero ads, and zero built-in auto-updater (updates are delivered exclusively via Microsoft Store).

DATA & UNINSTALL:
All notes (lanepin-data.json) and size-capped local logs (lanepin.log, max 512 KiB, zero player identifiers) stay inside the app's local package data folder and are removed on uninstall.

THIRD-PARTY / TRADEMARK COMPLIANCE:
LanePin is an unofficial fan tool displaying both Riot Games' General Policies disclaimer and Legal Jibber Jabber §6 notice in this listing, on every page of https://wine-2.github.io/lanepin/, and inside the app's Settings > About section. Riot Developer Portal registration status: see docs/RIOT_PORTAL_APPLICATION.md.
```

---

## 6. Store Screenshots & Assets Checklist

Partner Center desktop requirements: 1–10 PNG screenshots (1920×1080 recommended) + Store logos/tiles (no default Tauri/winapp icons remaining!).

Already captured from v0.4.1 in `docs/img/` (clean, zero player names, zero Riot splash art, zero third-party sheets):
1. `docs/img/main-matchup-3slots.png` — Main editor with 3-color semantic anchors
2. `docs/img/overlay-locked-compact.png` — Click-through compact 3-slot overlay
3. `docs/img/overlay-edit.png` — Unlocked overlay edit mode + 1-click lane swap
4. `docs/img/tutorial-step1.png` — 3-step onboarding guide (Borderless & placement diagram)
5. `docs/img/settings-presets-opacity.png` — Settings (presets, opacity, opt-in champ select OFF, shortcut keysets)
6. `docs/img/sheets-preview.png` — Public CSV sheet import with column mapping preview

> For Partner Center upload, export 1920×1080 canvas composites (or capture full 1920×1080 scenes with Practice Tool Borderless + overlay) using these exact scenes, ensuring no Riot logos or champion art dominate the Store graphics (§10.1.1 / §11.2).

---

## 7. Pre-Submission Landmine Checklist (Top 10)

- [ ] **1. Riot Developer Portal registration + LP disclaimers:** Submit `docs/RIOT_PORTAL_APPLICATION.md`; confirm `https://wine-2.github.io/lanepin/`, `/privacy.html`, `/terms.html`, `/support.html` return HTTP 200 with both Riot disclaimers and `kukubb13251@gmail.com`.
- [ ] **2. Zero enemy CD / flash timer UI verified:** Confirmed clean in v0.4.1 codebase audit (2026-12-08).
- [ ] **3. Privacy Policy URL entered in Partner Center (§10.5.1):** `https://wine-2.github.io/lanepin/privacy.html`.
- [ ] **4. LoL dependency disclosure at top of Store Description (§10.2.4):** Included in §2 & §3 above.
- [ ] **5. `runFullTrust` explanation + `Notes for certification` (Demo mode + video URL):** Included in §4 & §5 above; record short live-match video and replace `<DEMO_VIDEO_URL>`.
- [ ] **6. MSIX manifest identity & version:** `Identity Name` / `Publisher` / `PublisherDisplayName` match Partner Center; `Version="0.4.1.0"`; `MinVersion="10.0.19041.0"`; all Store tile/logo assets replaced (WACK pass).
- [ ] **7. No Tauri updater + WebView2 startup check:** Confirmed zero `tauri-plugin-updater` in `Cargo.toml`; verify startup `GetAvailableCoreWebView2BrowserVersionString` check in MSIX packaging PR.
- [ ] **8. Store artwork compliance (§10.1.1 / §11.2):** No Riot logos, no champion splash art as Store hero, no "Official" in title/copy.
- [ ] **9. `127.0.0.1:2999` TLS pinning (`riotgames.pem`) & LCU decision:** Confirm whether Store/Riot release binary keeps opt-in LCU or disables it via feature flag (see Decision Memo in `docs/RIOT_PORTAL_APPLICATION.md`), and verify `riotgames.pem` pinning on Windows Practice Tool before final MSIX upload.
- [ ] **10. Individual Partner Center account:** Registered via `storedeveloper.microsoft.com` with legal personal name matching ID and non-company publisher display name.
