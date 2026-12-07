# Microsoft Store Submission Draft — LanePin v0.3.0

> Copy-paste draft for Partner Center. English is the primary listing; Japanese (ja-JP) is a second listing.
> Every claim describes the v0.3.0 build. Only the items in **§7 Open items** remain (public URLs, screenshots, signing).
>
> **Package type:** the current build (`src-tauri/tauri.conf.json` → `bundle.targets: ["nsis"]`) produces a Win32 **EXE installer (NSIS)**.
> Submit it as an **"EXE or MSI app"** product in Partner Center. If the build later switches to MSIX, use **§4b** for the `runFullTrust` justification.

---

## 1. Product identity

| Field | Value |
|---|---|
| Reserved name | LanePin |
| Version | 0.3.0 |
| Category | Utilities & tools (secondary candidate: Productivity) |
| Price | Free (no in-app purchases, no ads) |
| Age rating | Complete the IARC questionnaire: no user interaction with others, no purchases, no user-generated content shared with others, no location, no personal data collection |
| Privacy policy URL | https://wine-2.github.io/lanepin/privacy.html *(§7)* |
| Website | https://wine-2.github.io/lanepin/ *(§7)* |
| Support contact | https://github.com/wine-2/lanepin/issues |
| Copyright | © 2026 wine-2 |
| App identifier | `com.lanepin.app` |

### EXE installer fields (Partner Center → Packages)

| Field | Value |
|---|---|
| Package URL | `https://github.com/wine-2/lanepin/releases/download/v0.3.0/<installer>.exe` *(§7 — must be a versioned, HTTPS, direct link to the signed installer)* |
| Architecture | x64 |
| Installer type | EXE (NSIS) |
| Silent install parameters | `/S` |
| Languages | English, Japanese |

---

## 2. Store listing — English (en-US)

### Product title (display name)

LanePin — Lightweight Matchup Notes Overlay

> Alternates if the title is too long for a surface: `LanePin: Matchup Notes Overlay` / `LanePin`

### Short description

Your own League of Legends matchup and champion notes in a small overlay. Notes open on the pick screen (optional) and in game, and you can edit them in place. Free, local only, no login.

### Description

LanePin is a small overlay for League of Legends players who keep their own matchup notes.

Write notes for each matchup, for your own champion, and for the champions you play against. LanePin opens the matching note on the pick screen (optional) and when the game starts, in a slim click-through overlay. Press Ctrl+Shift+2 to edit it in place. When the game ends, add one line about what you learned.

NEW IN 0.3.0
• Notes on the pick screen — during champion select, LanePin can open notes for your pick and for enemy champions already shown on screen. Optional; turn it off in Settings. If it is unavailable, LanePin waits for the game to start.
• New default hotkeys Ctrl+Shift+1 / Ctrl+Shift+2 / Ctrl+Shift+3 — show or hide the overlay, edit and move it, and switch note slots. To change a key, click the field in Settings and press the key you want. Each key is registered separately, and Settings shows if another app already uses it.
• Windows 11 style interface — Segoe UI Variable text, a neutral dark palette, and a single header row. The overlay shows only the champion names and your note while you play.

ALSO INCLUDED
• Three note slots — Matchup note (you vs them), My champion note, and Champion-you-face note. Any length, line breaks allowed, optional 3-line template.
• Edit on the overlay — Ctrl+Shift+2 unlocks it; Ctrl+Enter or Ctrl+Shift+2 saves and returns it to click-through.
• Display presets — Standard (Pin, matchup and my champion), Minimal (Peek, matchup only), Detailed (Pin, all three). Text size, opacity and hotkeys can be changed.
• Pin / Peek modes — keep notes visible, or show them only when you press Ctrl+Shift+1. Borderless mode and second monitor supported.
• Public sheet reader — optionally load a public Google Sheet (CSV) or JSON pack a community author published, shown read-only with the author's name and patch label. Nothing is bundled.
• Post-game note — one line after each game, saved locally.
• Automatic matchup detection — uses Riot's official, read-only Live Client Data API on your own PC (127.0.0.1:2999). Switch the matchup manually with one click.
• Demo mode — try the overlay without launching the game.

PRIVATE AND LOCAL
• Native Rust/Tauri app. No other platform required.
• No memory reading, no DirectX hooks, no game-file changes.
• The optional pick-screen feature extracts only your champion and position, and the champion and assigned position of enemy champions already picked and shown on screen (the enemy position is used only to find your lane opponent). All other data, including player names and Riot IDs, is discarded without being displayed, saved, logged or sent.
• No account, no login, no ads, no trackers. Your notes stay on your PC.
• Free.

LanePin shows only notes you (or an author you chose) wrote. It does not provide in-game advice.

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

### What's new in this version

0.3.0 — Optional notes on the pick screen, new default hotkeys Ctrl+Shift+1 / Ctrl+Shift+2 / Ctrl+Shift+3 with key recording in Settings, independent hotkey registration with conflict display, and a Windows 11 style interface.

### Product features (bullet list field, max 20)

- Free-text matchup notes with line breaks and an optional 3-line template
- Three note slots: Matchup, My champion, Champion you face
- Optional notes on the pick screen (champion select)
- Edit notes directly on the overlay (Ctrl+Shift+2 to edit, Ctrl+Enter to save)
- Default hotkeys Ctrl+Shift+1 / Ctrl+Shift+2 / Ctrl+Shift+3, recorded by pressing the key in Settings
- Three display presets: Standard, Minimal, Detailed
- Pin / Peek overlay modes
- Adjustable text size and opacity
- Windows 11 style interface
- Read-only public Google Sheet (CSV) / JSON pack reader with author credit
- One-line post-game note saved locally
- Automatic matchup detection via the official read-only Live Client Data API
- Demo mode to try the overlay without launching the game
- Click-through transparent overlay, Borderless and second-monitor support
- No account, no ads, no trackers, 100% local data

### Search terms (max 7)

1. League of Legends notes
2. matchup notes
3. LoL overlay
4. lightweight overlay
5. game notes
6. champion select notes
7. champion notes

---

## 3. ストア掲載情報 — 日本語 (ja-JP)

### 製品名

LanePin — 対面メモ オーバーレイ

### 短い説明

League of Legends の自分の対面メモとチャンピオンメモを小さなオーバーレイに表示します。ピック画面（任意）と試合中に該当メモが開き、その場で書き直せます。無料、PC内保存、ログイン不要。

### 説明

LanePin は、自分の対面メモを書きためている League of Legends プレイヤー向けの小さなオーバーレイです。

対面ごと、自分のチャンピオンごと、相手チャンピオンごとにメモを書いておけます。ピック画面（任意）と試合開始時に、該当するメモをクリック透過のオーバーレイに表示します。Ctrl+Shift+2 を押すとその場で書き直せます。試合が終わったら、気づいたことを1行追記できます。

0.3.0 の変更点
・ピック画面でメモを表示：チャンピオン選択中、自分のピックと画面に表示済みの相手チャンピオンのメモを開けます。任意の機能で、設定からオフにできます。使えない場合は試合開始を待って動作します。
・初期ショートカットを Ctrl+Shift+1／Ctrl+Shift+2／Ctrl+Shift+3 に変更：オーバーレイの表示切替、編集・移動、メモ枠の切替。変更するときは設定の入力欄をクリックして使いたいキーを押します。キーは1つずつ登録され、他のアプリと重なっている場合は設定画面に表示されます。
・Windows 11 に合わせた画面：Segoe UI Variable と落ち着いたダーク配色、1段にまとめたヘッダー。プレイ中のオーバーレイはチャンピオン名とメモ本文だけを表示します。

そのほかの機能
・3種類のメモ：対面メモ（自分 vs 相手）、自分のチャンピオンのメモ、相手チャンピオンのメモ。改行も自由に使え、3行テンプレートも挿入できます。
・オーバーレイ上で編集：Ctrl+Shift+2 で編集モード。Ctrl+Enter か Ctrl+Shift+2 で保存し、クリック透過に戻ります。
・表示プリセット：標準（Pin、対面と自分のチャンピオン）、最小（Peek、対面のみ）、詳細（Pin、3種類すべて）。文字サイズ、透過度、ショートカットも変更できます。
・Pin／Peek：常に表示するか、Ctrl+Shift+1 を押したときだけ表示するかを選べます。ボーダーレス表示とセカンドモニターに対応。
・公開シートの読み込み：著者が公開している Google Sheet（CSV）や JSON パックを任意で読み込み、著者名とパッチ表記を付けて閲覧専用で表示します。同梱はしません。
・試合後の1行メモ：試合ごとに1行、PC内に保存します。
・対面の自動検出：PC内で動く Riot 公式の読み取り専用 Live Client Data API（127.0.0.1:2999）を使います。対面は1クリックで手動切替もできます。
・デモモード：LoL を起動せずにオーバーレイを試せます。

PC内で完結
・Rust/Tauri 製のネイティブアプリで、他のプラットフォームは不要です。
・メモリ読み取り、DirectXフック、ゲームファイルの改変は行いません。
・任意のピック画面機能が取り出すのは、自分のチャンピオンとポジション、および選択済みとして画面に表示されている相手チャンピオンとその割り当てポジション（対面の判定にのみ使用）だけです。プレイヤー名や Riot ID などそれ以外の情報は破棄し、表示・保存・ログ出力・外部送信は行いません。
・アカウント、ログイン、広告、トラッカーはありません。メモはPC内に保存されます。
・無料。

LanePin が表示するのは、あなた（またはあなたが選んだ著者）が書いたメモのみで、試合中の助言機能はありません。

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

### このバージョンの新機能

0.3.0 — ピック画面でのメモ表示（任意）、初期ショートカット Ctrl+Shift+1／Ctrl+Shift+2／Ctrl+Shift+3 と設定画面でのキー録音、ショートカットの個別登録と競合表示、Windows 11 に合わせた画面デザインに対応しました。

### 検索キーワード（最大7）

1. LoL メモ
2. 対面メモ
3. League of Legends
4. オーバーレイ
5. 軽量
6. ピック画面
7. ゲームメモ

---

## 4. Notes for certification (reviewer-facing, English)

> Paste into Partner Center → Submission options → "Notes for certification".

LanePin is a Win32 desktop app (Tauri 2.x: Rust + WebView2), distributed as a signed NSIS EXE installer (silent install: `/S`). It displays the user's own text notes in a small overlay window while they play League of Legends. No account or login is required, so no test credentials are needed.

**How to test without the game (about 1 minute)**

1. Launch LanePin. The main window opens.
2. Click the **demo** button in the main window. A simulated matchup starts and the transparent overlay appears with notes for that matchup.
3. Press **Ctrl+Shift+2** to unlock the overlay, type into the note, then press **Ctrl+Enter** (or Ctrl+Shift+2) to save. The overlay returns to click-through. **Ctrl+Shift+1** shows or hides the overlay and **Ctrl+Shift+3** switches note slots.
4. In Settings, switch between the display presets (Standard / Minimal / Detailed) and see the overlay update. The hotkey fields accept a new key when clicked. The **About** section in Settings shows the Riot Games disclaimer.
5. End the demo. The post-game one-line prompt appears.

The optional pick-screen feature needs a running League Client in champion select and cannot be shown in demo mode. When the League Client is not running, LanePin makes no request to it.

**Why a full-trust Win32 process is needed**

1. **Local loopback connections.** League of Legends itself serves Riot Games' official, read-only Live Client Data API on `https://127.0.0.1:2999` while a game is running. LanePin polls one endpoint (`/liveclientdata/allgamedata`, read-only GET, every ~2.5 s) to know which matchup note to display. If the user turns on the optional pick-screen feature, LanePin also sends read-only GET requests to one League Client endpoint on the loopback address (`https://127.0.0.1:<port>/lol-champ-select/v1/session`; the port and local credentials come from the client's own lockfile). From the response LanePin extracts only the user's own `championId` / `assignedPosition` and the `championId` / `assignedPosition` of enemy champions already picked and shown on screen (the enemy position is used only for lane matching); all other fields, including player names and account identifiers, are discarded without being displayed, saved, logged or sent. LanePin does not open any listening port and does not connect to any other local service.
2. **Click-through transparent overlay window.** The overlay is a separate always-on-top, transparent, frameless window that can ignore mouse input so clicks pass through to the window underneath, keeping notes visible over a borderless game window. Global hotkeys (default `Ctrl+Shift+1` show/hide, `Ctrl+Shift+2` edit/lock, `Ctrl+Shift+3` switch note slot; user-configurable) are each registered independently through the standard Windows hotkey API.

LanePin does **not** read or write other processes' memory, inject DLLs, hook DirectX or any graphics API, install drivers or services, or modify game files.

**Certificate handling for loopback endpoints (scoped exception)**

The Live Client Data API and the League Client's local API are served over HTTPS with self-signed certificates. LanePin uses a **dedicated** `reqwest` HTTP client that accepts those self-signed certificates. This client is used **only** for the fixed loopback URLs `https://127.0.0.1:2999/liveclientdata/allgamedata` and `https://127.0.0.1:<port>/lol-champ-select/v1/session`.

- The HTTP client for the optional, user-entered public Google Sheet / JSON pack URLs is a **completely separate** instance with full, strict TLS certificate validation. It accepts only `https://` URLs and rejects localhost / loopback hosts.
- LanePin does **not** install, add, or modify any certificate in the Windows certificate store.
- LanePin does not intercept, proxy, or decrypt any other traffic.

**Network usage summary**

- `https://127.0.0.1:2999` — local, read-only (game data stays on the device).
- `https://127.0.0.1:<port>/lol-champ-select/v1/session` — local, read-only, only when the optional pick-screen feature is on (data stays on the device).
- User-entered public Google Sheet (CSV) / JSON URLs — HTTPS GET only, only when the user adds or refreshes a sheet.
- No telemetry, no ads, no analytics, no backend server. A local diagnostic log `%APPDATA%\com.lanepin.app\lanepin.log` (size-capped) records crashes/errors and operational events such as startup, hotkey registration status, window operations and API state changes (including `MATCH` lines with resolved champion names). It never contains player identifiers or lockfile credentials and is never uploaded.

**Third-party / trademark notice**

LanePin is an unofficial fan tool. It displays the Riot Games "Legal Jibber Jabber" disclaimer in this listing, on every page of the website, and in the app's About section (Settings tab). Riot Developer Portal product registration: see `docs/RIOT_PORTAL_APPLICATION.md` (status listed in §7).

### 4b. If submitted as MSIX instead — `runFullTrust` justification

> Use this paragraph only if the package type changes to MSIX.

LanePin is a Win32 desktop application packaged with the Desktop Bridge and declares `runFullTrust` as its only restricted capability. Full trust is required because (1) packaged AppContainer apps are blocked from loopback connections by default, and LanePin must read the game's local, read-only Live Client Data API at `https://127.0.0.1:2999` (and, when the user enables the optional pick-screen feature, the League Client's local champion select endpoint); and (2) the click-through transparent always-on-top overlay window and global hotkeys use Win32 window and hotkey APIs that require a full-trust desktop process.

---

## 5. 審査担当者向けメモ（日本語訳・社内確認用）

> Partner Center には英語版（第4章）を貼り付けます。以下は内容確認用の日本語訳です。

- LanePin は Tauri 2.x（Rust + WebView2）製の Win32 デスクトップアプリで、署名済み NSIS インストーラー（サイレントインストール `/S`）で配布します。プレイ中に自分のテキストメモを小さなオーバーレイに表示します。ログイン不要のため、テスト用アカウントはありません。
- **ゲームなしでのテスト方法（約1分）**
  1. LanePin を起動（メイン画面が開く）。
  2. メイン画面の**デモ**ボタンをクリック → 仮想の対面が始まり、透明オーバーレイにメモが表示される。
  3. **Ctrl+Shift+2** で編集モード → メモを入力 → **Ctrl+Enter**（または Ctrl+Shift+2）で保存し、クリック透過に戻る。**Ctrl+Shift+1** で表示切替、**Ctrl+Shift+3** でメモ枠切替。
  4. 設定で表示プリセット（標準／最小／詳細）を切り替えて表示の変化を確認。ショートカット欄はクリックしてキーを押すと変更できる。設定内の **About** に Riot 免責文が表示される。
  5. デモを終了 → 試合後の1行メモが表示される。
  - 任意のピック画面機能は、起動中の League Client でチャンピオン選択に入っている必要があるため、デモでは確認できない。League Client が起動していなければ、本アプリはそこへ一切リクエストしない。
- **フルトラストの Win32 プロセスが必要な理由**
  1. **`127.0.0.1:2999` へのローカル ループバック通信**：試合中、League of Legends 本体が Riot 公式の読み取り専用 Live Client Data API を `https://127.0.0.1:2999` で提供します。表示するメモを決めるため、1つのエンドポイント（`/liveclientdata/allgamedata`）へ約2.5秒ごとに読み取り専用の GET を送ります。任意のピック画面機能をオンにした場合は、League Client の1つのエンドポイント（`https://127.0.0.1:<port>/lol-champ-select/v1/session`。ポートとローカル認証情報はクライアント自身の lockfile から取得）にも読み取り専用の GET を送り、応答から自分の `championId`／`assignedPosition` と、選択済みとして画面に表示されている相手の `championId`／`assignedPosition`（対面の判定にのみ使用）だけを取り出します。プレイヤー名やアカウントの識別子を含むそれ以外のフィールドは破棄し、表示・保存・ログ出力・外部送信は行いません。待ち受けポートは開かず、他のローカルサービスにも接続しません。
  2. **クリック透過の透明オーバーレイ**：常に最前面・透明・枠なしの独立ウィンドウで、マウス入力を無視して下のウィンドウへクリックを透過させ、ボーダーレスのゲーム画面上にメモを表示します。グローバルホットキー（初期設定 表示切替=`Ctrl+Shift+1`、編集・固定=`Ctrl+Shift+2`、メモ枠切替=`Ctrl+Shift+3`。変更可）は、標準の Windows ホットキー API で1つずつ独立して登録します。
  - 他プロセスのメモリ読み書き、DLL注入、DirectX 等のグラフィックAPIフック、ドライバ・サービスのインストール、ゲームファイル改変は一切行いません。
- **ループバック先の証明書の扱い（限定的な例外）**：Live Client Data API と League Client のローカルAPIは自己署名証明書の HTTPS で提供されます。この自己署名証明書を許可するのは、固定URL `https://127.0.0.1:2999/liveclientdata/allgamedata` と `https://127.0.0.1:<port>/lol-champ-select/v1/session` 専用の `reqwest` クライアントだけです。
  - ユーザーが入力した公開 Google Sheet / JSON の URL を取得するクライアントは**完全に別インスタンス**で、厳格な証明書検証を行い、`https://` 以外と localhost / ループバック宛てを拒否します。
  - Windows の証明書ストアへの証明書の追加・変更は一切行いません。
  - 他の通信の傍受・プロキシ・復号は行いません。
- **通信の一覧**：`127.0.0.1:2999`（ローカル・読み取り専用）／`127.0.0.1:<port>/lol-champ-select/v1/session`（ローカル・読み取り専用、任意機能がオンのときのみ）／ユーザー入力の公開シートURL（HTTPS GET、追加・更新時のみ）。テレメトリ・広告・解析・バックエンドサーバーはありません。ローカルの診断ログ `%APPDATA%\com.lanepin.app\lanepin.log`（サイズ上限あり）に、クラッシュ・エラーと、起動・ショートカット登録状態・ウィンドウ操作・API状態遷移（解決済みチャンピオン名を含む `MATCH` 行）などを記録します。プレイヤー識別子や lockfile の認証情報は記録せず、外部送信もしません。

---

## 6. Screenshots / assets

Required by Partner Center (desktop): at least 1, recommended 4+ at **1920×1080** (PNG). Suggested set — the same scenes as `docs/img/` on the website (see `docs/img/README.md`):

1. Overlay in Pin mode over a game screen (Standard preset)
2. Overlay in edit mode (Ctrl+Shift+2), editing a free-text note
3. Champion select with the matchup note shown (optional pick-screen feature; crop so no player names are visible)
4. Settings → display presets (Standard / Minimal / Detailed) and the hotkey fields (Ctrl+Shift+1 / Ctrl+Shift+2 / Ctrl+Shift+3)
5. Post-game one-line prompt

Also needed: Store logo (1:1, 300×300 minimum) and app icons (already in `src-tauri/icons/`).

---

## 7. Open items (fill before submitting)

- [ ] **Public URLs:** `docs/` is live on GitHub Pages / Cloudflare Pages and these open without login: website `https://wine-2.github.io/lanepin/`, privacy `…/privacy.html`, terms `…/terms.html`. If the domain differs, replace it in §1 and in `RIOT_PORTAL_APPLICATION.md`.
- [ ] **Installer URL:** v0.3.0 is published on GitHub Releases; paste the versioned direct `.exe` link into §1 "Package URL".
- [ ] **Code signing:** the NSIS installer is signed with a certificate from a CA trusted by Windows (required for EXE/MSI Store submissions).
- [ ] **Store screenshots:** capture the 5 scenes in §6 at 1920×1080 from the v0.3.0 build, plus the 300×300 Store logo.
- [ ] **Riot Developer Portal:** registration submitted; note the status / product ID here: `________`.
- [ ] Screenshots contain no third-party sheet content without the author's permission, and no summoner names or Riot IDs (Streamer Mode on for champion select captures).
- [ ] The demo button label in the v0.3.0 UI is checked; add the exact EN / JP labels to §4 and §5 if reviewers need them.
