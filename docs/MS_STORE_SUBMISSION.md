# Microsoft Store Submission Draft — LanePin v0.2.0

> Copy-paste draft for Partner Center. English is the primary listing; Japanese (ja-JP) is a second listing.
> Every claim describes the v0.2.0 build. Only the items in **§7 Open items** remain (public URLs, screenshots, signing).
>
> **Package type:** the current build (`src-tauri/tauri.conf.json` → `bundle.targets: ["nsis"]`) produces a Win32 **EXE installer (NSIS)**.
> Submit it as an **"EXE or MSI app"** product in Partner Center. If the build later switches to MSIX, use **§4b** for the `runFullTrust` justification.

---

## 1. Product identity

| Field | Value |
|---|---|
| Reserved name | LanePin |
| Version | 0.2.0 |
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
| Package URL | `https://github.com/wine-2/lanepin/releases/download/v0.2.0/<installer>.exe` *(§7 — must be a versioned, HTTPS, direct link to the signed installer)* |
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

Your own matchup and champion notes for League of Legends, pinned in a slim overlay you can edit in place. No Overwolf, no login, 100% local and free.

### Description

LanePin is a lightweight sticky-note overlay for League of Legends players who keep their own matchup notes.

Write free-form notes for each matchup, for your own champion, and for the champions you play against. When a game starts, LanePin opens the matching notes in a slim, click-through overlay. Want to change something? Unlock the overlay and type right into it. When the game ends, add one line about what you learned.

WHAT'S IN v0.2
• Free-text notes in 3 slots — Matchup note (you vs them), My champion note, and Champion-you-face note. Any length, line breaks welcome, and a one-click 3-line template.
• Edit right on the overlay — press Alt+L to unlock and type like a sticky note. Ctrl+Enter or Alt+L saves instantly and locks it back to click-through.
• 3 simple presets — ⭐ Recommended (Pin + Matchup & My champion), 🪶 Ultra-minimal (Peek + Matchup only), 📚 Deep study (Pin + all three). Text size, opacity and shortcuts are customizable.

ALSO INCLUDED
• Pin / Peek modes — keep notes visible, or show them only when you press a hotkey (default Alt+M). Borderless mode and second monitor supported.
• Public sheet reader — optionally load a public Google Sheet (CSV) or JSON pack a community author published, shown read-only with the author's name and patch label. Nothing is bundled.
• 3-second post-game note — one line after each game, saved locally.
• Automatic matchup detection — uses only Riot's official, read-only Live Client Data API on your own PC (127.0.0.1:2999). Switch the matchup manually with one click.
• Demo mode — try everything without launching the game.

LIGHTWEIGHT AND PRIVATE
• No Overwolf or other platform required — native Rust/Tauri app.
• No memory reading, no DirectX hooks, no game-file changes.
• No account, no login, no ads, no trackers. Your notes never leave your PC.
• Free.

LanePin shows only notes you (or an author you chose) wrote. It does not provide in-game advice.

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

### What's new in this version

v0.2.0 — Free-text notes in three slots (matchup / my champion / champion you face), edit notes directly on the overlay (Alt+L to unlock, Ctrl+Enter to save), three one-click presets, and customizable text size, opacity and shortcuts.

### Product features (bullet list field, max 20)

- Free-text matchup notes with line breaks and a one-click 3-line template
- Three note slots: Matchup, My champion, Champion you face
- Edit notes directly on the overlay (Alt+L unlock, Ctrl+Enter save)
- Three presets: Recommended, Ultra-minimal, Deep study
- Pin / Peek overlay modes with customizable hotkeys
- Adjustable text size and opacity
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
6. no Overwolf
7. champion notes

---

## 3. ストア掲載情報 — 日本語 (ja-JP)

### 製品名

LanePin — 軽量対面メモ オーバーレイ

### 短い説明

League of Legends の自分の対面メモ・チャンプメモを、その場で書けるスリムなオーバーレイに表示。Overwolf不要・ログイン不要・完全ローカル・無料。

### 説明

LanePin は、自分の対面メモを書きためている League of Legends プレイヤー向けの軽量な付箋オーバーレイです。

対面ごと・自分のチャンプごと・相手チャンプごとに、自由にメモを書いておきます。試合が始まると、該当するメモをクリック透過のスリムなオーバーレイに表示。書き直したくなったら、ロックを外してオーバーレイの上でそのまま入力できます。試合が終わったら、学んだことを1行だけ追記。

v0.2 の新機能
• 自由テキスト×3枠メモ — 対面メモ（自分 vs 相手）・自分チャンプ共通メモ・敵対策共通メモ。行数自由・改行OK、3行テンプレも1クリックで挿入。
• POPの上で直接編集 — Alt+L でロック解除して付箋のように入力。Ctrl+Enter か Alt+L で即保存し、クリック透過に再ロック。
• 迷わない3プリセット — ⭐おすすめ（Pin＋対面＆自分チャンプ）／🪶超ミニマル（Peek＋対面のみ）／📚ガッツリ研究（Pin＋全表示）。文字サイズ・透過度・ショートカットも調整可能。

そのほかの機能
• Pin / Peek モード — 常時表示、またはホットキー（初期設定 Alt+M）を押したときだけ表示。ボーダーレス表示・2ndモニターに対応。
• 公開シートリーダー — 著者が公開している Google Sheet（CSV）や JSON パックを任意で読み込み、著者名とパッチ表記付きで閲覧専用表示。同梱はしません。
• 試合後3秒の1行メモ — 試合ごとに1行、ローカルに保存。
• 対面の自動検出 — あなたのPC内で動く Riot 公式の読み取り専用 Live Client Data API（127.0.0.1:2999）のみを使用。1クリックで手動切替も可能。
• デモモード — LoLを起動せずにすべての表示を試せます。

軽量・プライベート
• Overwolf などのプラットフォーム不要。Rust/Tauri 製のネイティブアプリ。
• メモリ読み取り・DirectXフック・ゲームファイル改変なし。
• アカウント・ログイン・広告・トラッカーなし。メモがPCの外に出ることはありません。
• 無料。

LanePin が表示するのは、あなた（またはあなたが選んだ著者）が書いたメモのみで、試合中の助言機能はありません。

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

### このバージョンの新機能

v0.2.0 — 自由テキストの3枠メモ（対面／自分チャンプ／敵対策）、オーバーレイ上での直接編集（Alt+L でロック解除、Ctrl+Enter で保存）、1クリックの3プリセット、文字サイズ・透過度・ショートカットのカスタマイズに対応しました。

### 検索キーワード（最大7）

1. LoL メモ
2. 対面メモ
3. League of Legends
4. オーバーレイ
5. 軽量
6. Overwolf不要
7. ゲームメモ

---

## 4. Notes for certification (reviewer-facing, English)

> Paste into Partner Center → Submission options → "Notes for certification".

LanePin is a Win32 desktop app (Tauri 2.x: Rust + WebView2), distributed as a signed NSIS EXE installer (silent install: `/S`). It displays the user's own text notes in a small overlay window while they play League of Legends. No account or login is required, so no test credentials are needed.

**How to test without the game (about 1 minute)**

1. Launch LanePin. The main window opens.
2. Click **Demo Match** at the top right of the main window (Japanese UI: 「LoLなしでテスト表示 (デモ開始)」). A simulated matchup starts and the transparent overlay appears with notes for that matchup.
3. Press **Alt+L** to unlock the overlay, type into the note, then press **Ctrl+Enter** (or Alt+L) to save. The overlay locks back to click-through.
4. In Settings, switch between the presets (Recommended / Ultra-minimal / Deep study) and see the overlay update. The **About** section in Settings shows the Riot Games disclaimer.
5. Click **End Demo (1-Line Popup)** (Japanese UI: 「デモ終了 (試合後メモ体験)」). The 3-second post-game one-line prompt appears.

**Why a full-trust Win32 process is needed**

1. **Local loopback connection to `127.0.0.1:2999`.** League of Legends itself serves Riot Games' official, read-only Live Client Data API on the local loopback address `https://127.0.0.1:2999` while a game is running. LanePin polls one endpoint (`/liveclientdata/allgamedata`, read-only GET, every ~2.5 s) to know which matchup note to display. LanePin does not open any listening port and does not connect to any other local service.
2. **Click-through transparent overlay window.** The overlay is a separate always-on-top, transparent, frameless window that can ignore mouse input so clicks pass through to the window underneath, keeping notes visible over a borderless game window. Global hotkeys (default `Alt+M` for Peek, `Alt+L` for lock/unlock) are registered through the standard Windows hotkey API.

LanePin does **not** read or write other processes' memory, inject DLLs, hook DirectX or any graphics API, install drivers or services, or modify game files.

**Certificate handling for `127.0.0.1:2999` (scoped exception)**

The Live Client Data API is served by the game over HTTPS with a self-signed certificate. LanePin uses a **dedicated** `reqwest` HTTP client that accepts that self-signed certificate. This client is used **only** for the fixed loopback URL `https://127.0.0.1:2999/liveclientdata/allgamedata`.

- The HTTP client for the optional, user-entered public Google Sheet / JSON pack URLs is a **completely separate** instance with full, strict TLS certificate validation. It accepts only `https://` URLs and rejects localhost / loopback hosts.
- LanePin does **not** install, add, or modify any certificate in the Windows certificate store.
- LanePin does not intercept, proxy, or decrypt any other traffic.

**Network usage summary**

- `https://127.0.0.1:2999` — local, read-only (game data stays on the device).
- User-entered public Google Sheet (CSV) / JSON URLs — HTTPS GET only, only when the user adds or refreshes a sheet.
- No telemetry, no ads, no analytics, no backend server. Crash/error details are written only to the local file `%APPDATA%\com.lanepin.app\lanepin.log` (size-capped) and are never uploaded.

**Third-party / trademark notice**

LanePin is an unofficial fan tool. It displays the Riot Games "Legal Jibber Jabber" disclaimer in this listing, on every page of the website, and in the app's About section (Settings tab). Riot Developer Portal product registration: see `docs/RIOT_PORTAL_APPLICATION.md` (status listed in §7).

### 4b. If submitted as MSIX instead — `runFullTrust` justification

> Use this paragraph only if the package type changes to MSIX.

LanePin is a Win32 desktop application packaged with the Desktop Bridge and declares `runFullTrust` as its only restricted capability. Full trust is required because (1) packaged AppContainer apps are blocked from loopback connections by default, and LanePin must read the game's local, read-only Live Client Data API at `https://127.0.0.1:2999`; and (2) the click-through transparent always-on-top overlay window and global hotkeys use Win32 window and hotkey APIs that require a full-trust desktop process.

---

## 5. 審査担当者向けメモ（日本語訳・社内確認用）

> Partner Center には英語版（第4章）を貼り付けます。以下は内容確認用の日本語訳です。

- LanePin は Tauri 2.x（Rust + WebView2）製の Win32 デスクトップアプリで、署名済み NSIS インストーラー（サイレントインストール `/S`）で配布します。プレイ中に自分のテキストメモを小さなオーバーレイに表示します。ログイン不要のため、テスト用アカウントはありません。
- **ゲームなしでのテスト方法（約1分）**
  1. LanePin を起動（メイン画面が開く）。
  2. メイン画面右上の **Demo Match**（日本語UI：「LoLなしでテスト表示 (デモ開始)」）をクリック → 仮想の対面が始まり、透明オーバーレイにメモが表示される。
  3. **Alt+L** でロック解除 → メモを入力 → **Ctrl+Enter**（または Alt+L）で保存し、クリック透過に再ロック。
  4. 設定でプリセット（おすすめ／超ミニマル／ガッツリ研究）を切り替えて表示の変化を確認。設定内の **About** に Riot 免責文が表示される。
  5. **End Demo (1-Line Popup)**（日本語UI：「デモ終了 (試合後メモ体験)」）→ 試合後3秒の1行メモが表示される。
- **フルトラストの Win32 プロセスが必要な理由**
  1. **`127.0.0.1:2999` へのローカル ループバック通信**：試合中、League of Legends 本体が Riot 公式の読み取り専用 Live Client Data API を `https://127.0.0.1:2999` で提供します。表示するメモを決めるため、1つのエンドポイント（`/liveclientdata/allgamedata`）へ約2.5秒ごとに読み取り専用の GET を送ります。待ち受けポートは開かず、他のローカルサービスにも接続しません。
  2. **クリック透過の透明オーバーレイ**：常に最前面・透明・枠なしの独立ウィンドウで、マウス入力を無視して下のウィンドウへクリックを透過させ、ボーダーレスのゲーム画面上にメモを表示します。グローバルホットキー（初期設定 Peek=`Alt+M`、ロック切替=`Alt+L`）は標準の Windows ホットキー API で登録します。
  - 他プロセスのメモリ読み書き、DLL注入、DirectX 等のグラフィックAPIフック、ドライバ・サービスのインストール、ゲームファイル改変は一切行いません。
- **`127.0.0.1:2999` の証明書の扱い（限定的な例外）**：Live Client Data API は自己署名証明書の HTTPS で提供されます。この自己署名証明書を許可するのは、固定URL `https://127.0.0.1:2999/liveclientdata/allgamedata` 専用の `reqwest` クライアントだけです。
  - ユーザーが入力した公開 Google Sheet / JSON の URL を取得するクライアントは**完全に別インスタンス**で、厳格な証明書検証を行い、`https://` 以外と localhost / ループバック宛てを拒否します。
  - Windows の証明書ストアへの証明書の追加・変更は一切行いません。
  - 他の通信の傍受・プロキシ・復号は行いません。
- **通信の一覧**：`127.0.0.1:2999`（ローカル・読み取り専用）／ユーザー入力の公開シートURL（HTTPS GET、追加・更新時のみ）。テレメトリ・広告・解析・バックエンドサーバーはありません。クラッシュ・エラー情報はローカルの `%APPDATA%\com.lanepin.app\lanepin.log`（サイズ上限あり）にのみ記録し、外部送信しません。

---

## 6. Screenshots / assets

Required by Partner Center (desktop): at least 1, recommended 4+ at **1920×1080** (PNG). Suggested set — the same scenes as `docs/img/` on the website (see `docs/img/README.md`):

1. Overlay in Pin mode with the three note tabs over a game screen (⭐ Recommended preset)
2. Overlay unlocked with Alt+L, editing a free-text note (inline edit mode)
3. Settings → preset picker (Recommended / Ultra-minimal / Deep study) with text size and opacity controls
4. Public sheet reader showing author name and patch label (use your own sample sheet, or an author's sheet only with permission)
5. Post-game one-line prompt

Also needed: Store logo (1:1, 300×300 minimum) and app icons (already in `src-tauri/icons/`).

---

## 7. Open items (fill before submitting)

- [ ] **Public URLs:** `docs/` is live on GitHub Pages / Cloudflare Pages and these open without login: website `https://wine-2.github.io/lanepin/`, privacy `…/privacy.html`, terms `…/terms.html`. If the domain differs, replace it in §1 and in `RIOT_PORTAL_APPLICATION.md`.
- [ ] **Installer URL:** v0.2.0 is published on GitHub Releases; paste the versioned direct `.exe` link into §1 "Package URL".
- [ ] **Code signing:** the NSIS installer is signed with a certificate from a CA trusted by Windows (required for EXE/MSI Store submissions).
- [ ] **Store screenshots:** capture the 5 scenes in §6 at 1920×1080 from the v0.2.0 build, plus the 300×300 Store logo.
- [ ] **Riot Developer Portal:** registration submitted; note the status / product ID here: `________`.
- [ ] Screenshots contain no third-party sheet content without the author's permission.
