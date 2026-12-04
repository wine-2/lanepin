# Microsoft Store (MSIX) Submission Draft — LanePin

> Copy-paste draft for Partner Center. English is the primary listing; Japanese (ja-JP) is a second listing.
> Replace `TODO` items before submitting. Keep every claim true to the submitted build.

---

## 1. Product identity

| Field | Value |
|---|---|
| Reserved name | LanePin |
| Category | Utilities & tools (secondary candidate: Productivity) |
| Price | Free (no in-app purchases, no ads) |
| Age rating | Complete the IARC questionnaire (no user interaction, no purchases, no user-generated content shared with others) |
| Privacy policy URL | `TODO: https://wine-2.github.io/lanepin/privacy.html` |
| Website | `TODO: https://wine-2.github.io/lanepin/` |
| Support contact | https://github.com/wine-2/lanepin/issues |
| Copyright | © 2026 wine-2 |

---

## 2. Store listing — English (en-US)

### Product title (display name)

LanePin — Lightweight Matchup Notes Overlay

> Alternates if the title is too long for a surface: `LanePin: Matchup Notes Overlay` / `LanePin`

### Short description

Your own matchup notes for League of Legends, pinned in a slim overlay. No Overwolf, no login, 100% local and free.

### Description

LanePin is a lightweight notes overlay for League of Legends players who keep their own matchup notes.

Write up to three lines for each champion matchup before you play. When a game starts, LanePin opens the matching note in a slim, click-through overlay. When the game ends, add one line about what you learned. That's it.

KEY FEATURES
• Pin / Peek modes — keep notes visible, or show them only while you hold a hotkey. Borderless mode and second monitor supported.
• Your 3-line notes — one short note per matchup, written by you, stored on your PC.
• Public sheet reader — optionally load a public Google Sheet (CSV) or JSON pack that a community author published, shown read-only with the author's name and patch label. Nothing is bundled.
• 3-second post-game journal — one line after each game, saved to a local JSON file.
• Automatic matchup detection — uses only Riot's official, read-only Live Client Data API on your own PC (127.0.0.1:2999). Switch the matchup manually with one click.

LIGHTWEIGHT AND PRIVATE
• No Overwolf or other platform required — native Rust/Tauri app.
• No memory reading, no DirectX hooks, no game-file changes.
• No account, no login, no ads, no trackers. Your notes never leave your PC.
• Free.

LanePin shows only static notes written before the game. It does not provide in-game advice.

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

### What's new in this version

First release.

### Product features (bullet list field, max 20)

- Pin / Peek overlay modes
- Up to 3 lines of notes per champion matchup
- Read-only public Google Sheet (CSV) / JSON pack reader with author credit
- One-line post-game journal saved locally
- Automatic matchup detection via the official read-only Live Client Data API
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

### Screenshots / assets

- `TODO:` 4+ screenshots at 1920×1080 (Pin mode, Peek mode, sheet reader, post-game prompt, notes editor)
- `TODO:` Store logo 300×300, app icons per MSIX requirements

---

## 3. ストア掲載情報 — 日本語 (ja-JP)

### 製品名

LanePin — 軽量対面メモ オーバーレイ

### 短い説明

League of Legends の自分の対面メモを、スリムなオーバーレイに表示。Overwolf不要・ログイン不要・完全ローカル・無料。

### 説明

LanePin は、自分の対面メモを書きためている League of Legends プレイヤー向けの軽量メモ オーバーレイです。

試合前に、チャンピオンの対面ごとに最大3行のメモを書いておきます。試合が始まると、該当するメモをクリック透過のスリムなオーバーレイに表示します。試合が終わったら、学んだことを1行だけ追記。それだけのツールです。

主な機能
• Pin / Peek モード — 常時表示、またはホットキーを押している間だけ表示。ボーダーレス表示・2ndモニターに対応。
• 自分の3行メモ — 対面ごとに自分で書く短いメモ。PC内に保存。
• 公開シートリーダー — 著者が公開している Google Sheet（CSV）や JSON パックを任意で読み込み、著者名とパッチ表記付きで閲覧専用表示。同梱はしません。
• 試合後3秒の1行メモ — 試合ごとに1行、ローカルのJSONファイルに保存。
• 対面の自動検出 — あなたのPC内で動く Riot 公式の読み取り専用 Live Client Data API（127.0.0.1:2999）のみを使用。1クリックで手動切替も可能。

軽量・プライベート
• Overwolf などのプラットフォーム不要。Rust/Tauri 製のネイティブアプリ。
• メモリ読み取り・DirectXフック・ゲームファイル改変なし。
• アカウント・ログイン・広告・トラッカーなし。メモがPCの外に出ることはありません。
• 無料。

LanePin が表示するのは試合前に書かれた静的なメモのみで、試合中の助言機能はありません。

LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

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

LanePin is a desktop app (Tauri 2.x: Rust + WebView2) packaged as MSIX. It displays the user's own text notes in a small overlay window while they play League of Legends. No account or login is required, so no test credentials are needed.

**How to test without the game:** Launch LanePin, open the notes editor, add a note for any matchup (e.g., "Ahri vs Zed"), and select that matchup manually from the overlay. The post-game prompt can be previewed from Settings → "Preview post-game prompt". `TODO: confirm these menu names match the submitted build.`

**Why the `runFullTrust` restricted capability is required**

LanePin is a Win32 desktop application (Desktop Bridge). Full trust is required for two technical reasons:

1. **Local loopback connection to `127.0.0.1:2999`.** League of Legends itself serves Riot Games' official, read-only Live Client Data API on the local loopback address `https://127.0.0.1:2999` while a game is running. LanePin polls this endpoint (read-only GET requests) to know which champion matchup note to display. Packaged AppContainer apps are blocked from loopback connections by default; running as a full-trust Win32 process lets LanePin read this local endpoint. LanePin does not open any listening port and does not connect to any other local service.
2. **Click-through transparent overlay window.** The overlay is a separate top-level Win32 window that uses extended window styles (`WS_EX_LAYERED`, `WS_EX_TRANSPARENT`, `WS_EX_TOPMOST`, `WS_EX_TOOLWINDOW`) so mouse clicks pass through to the window underneath and the notes stay visible over a borderless game window. A global hotkey (`RegisterHotKey`) is used for the "Peek" mode (show notes while the key is held). These Win32 window APIs require a full-trust desktop process.

LanePin does **not** read or write other processes' memory, inject DLLs, hook DirectX or any graphics API, install drivers or services, or modify game files.

**Certificate handling for `127.0.0.1:2999` (scoped exception)**

The Live Client Data API is served by the game over HTTPS with a self-signed certificate issued by Riot Games. To connect to it, LanePin uses a dedicated HTTP client whose relaxed certificate validation applies **only** to requests to the exact origin `https://127.0.0.1:2999`. `TODO: state the final implementation — preferably "LanePin validates the server certificate against Riot's published root certificate (riotgames.pem) bundled in the app", otherwise "certificate validation is skipped for this single loopback origin only".`

- All other HTTPS requests (the optional, user-entered public Google Sheet / JSON pack URLs) use normal, full certificate validation.
- LanePin does **not** install, add, or modify any certificate in the Windows certificate store.
- LanePin does not intercept, proxy, or decrypt any other traffic.

**Network usage summary**

- `https://127.0.0.1:2999` — local, read-only (game data stays on the device).
- User-entered public Google Sheet (CSV) / JSON URLs — HTTPS GET only, only when the user adds or refreshes a sheet.
- No telemetry, no ads, no analytics, no backend server.

**Third-party / trademark notice**

LanePin is an unofficial fan tool. It displays the Riot Games "Legal Jibber Jabber" disclaimer in the listing, on the website, and in the app. Riot Developer Portal product registration: `TODO: registration status / product ID`.

---

## 5. 審査担当者向けメモ（日本語訳・社内確認用）

> Partner Center には英語版（第4章）を貼り付けます。以下は内容確認用の日本語訳です。

- LanePin は Tauri 2.x（Rust + WebView2）製の MSIX パッケージ デスクトップアプリで、プレイ中に自分のテキストメモを小さなオーバーレイに表示します。ログイン不要のため、テスト用アカウントはありません。
- **ゲームなしでのテスト方法**：起動 → メモエディタで任意の対面（例「Ahri vs Zed」）にメモを追加 → オーバーレイから手動で選択。試合後ポップアップは 設定 →「試合後ポップアップのプレビュー」で確認可能（`TODO: 実ビルドのメニュー名と一致させる`）。
- **`runFullTrust` が必要な理由**
  1. **`127.0.0.1:2999` へのローカル ループバック通信**：試合中、League of Legends 本体が Riot 公式の読み取り専用 Live Client Data API を `https://127.0.0.1:2999` で提供します。表示するメモを決めるため、ここへ読み取り専用の GET を送ります。AppContainer アプリは既定でループバック通信がブロックされるため、フルトラストの Win32 プロセスとして動作させます。待ち受けポートは開かず、他のローカルサービスにも接続しません。
  2. **クリック透過の透明オーバーレイ**：拡張ウィンドウスタイル（`WS_EX_LAYERED` / `WS_EX_TRANSPARENT` / `WS_EX_TOPMOST` / `WS_EX_TOOLWINDOW`）を使う独立したトップレベル Win32 ウィンドウで、クリックを下のウィンドウへ透過させ、ボーダーレスのゲーム画面上にメモを表示します。Peek モード用にグローバルホットキー（`RegisterHotKey`）を使います。これらの Win32 API にはフルトラストが必要です。
  - 他プロセスのメモリ読み書き、DLL注入、DirectX 等のグラフィックAPIフック、ドライバ・サービスのインストール、ゲームファイル改変は一切行いません。
- **`127.0.0.1:2999` の証明書の扱い（限定的な例外）**：Live Client Data API は Riot が発行した自己署名証明書の HTTPS で提供されます。証明書検証の緩和は、オリジン `https://127.0.0.1:2999` 宛ての専用HTTPクライアントだけに限定します（`TODO: 最終実装を明記。推奨は「アプリ同梱の Riot 公開ルート証明書 riotgames.pem で検証」`）。
  - それ以外の HTTPS（ユーザーが入力した公開 Google Sheet / JSON の URL）は通常どおり完全な証明書検証を行います。
  - Windows の証明書ストアへの証明書の追加・変更は行いません。
  - 他の通信の傍受・プロキシ・復号は行いません。
- **通信の一覧**：`127.0.0.1:2999`（ローカル・読み取り専用）／ユーザー入力の公開シートURL（HTTPS GET、追加・更新時のみ）。テレメトリ・広告・解析・バックエンドサーバーはありません。

---

## 6. Pre-submission checklist

- [ ] `docs/` is live on GitHub Pages / Cloudflare Pages and the URLs above are filled in
- [ ] Privacy policy URL opens without login
- [ ] `runFullTrust` is the only restricted capability declared in `Package.appxmanifest` (`TODO:` confirm with the app build)
- [ ] Certificate handling statement matches the final implementation
- [ ] "How to test" menu names match the build
- [ ] Riot disclaimer visible in the app's About screen
- [ ] Screenshots contain no third-party sheet content without the author's permission
