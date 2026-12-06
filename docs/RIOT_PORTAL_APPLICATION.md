# Riot Developer Portal — Product Registration Draft (LanePin v0.2.0)

> Copy-paste draft for the Riot Developer Portal "Register Product" form.
> Every statement below describes the v0.2.0 build. If a feature changes, update this file first.
> Only the items in **[Before submitting](#before-submitting)** remain open (public URLs).

---

## Product Name

LanePin

## Product URL (website)

https://wine-2.github.io/lanepin/ *(see checklist — confirm it is live)*

- Privacy Policy: https://wine-2.github.io/lanepin/privacy.html
- Terms of Service: https://wine-2.github.io/lanepin/terms.html
- Source / issue tracker: https://github.com/wine-2/lanepin
- Beta downloads: https://github.com/wine-2/lanepin/releases

## Product Type / Game

- Game: League of Legends
- Type: Desktop application (Windows 10/11, Tauri 2.x / Rust + WebView2)
- Version: 0.2.0
- Distribution: GitHub Releases (Windows beta for testers) now; Microsoft Store (free) planned

## Short Description (1–2 sentences)

LanePin is a free, lightweight Windows overlay that shows the player's own personal matchup and champion notes and lets them add a one-line note after each game. It uses only the official, read-only Live Client Data API on `127.0.0.1:2999` to open the right note automatically.

## Full Description

LanePin is a personal study notebook for League of Legends players, displayed as a small sticky-note overlay.

- **Free-text notes in three slots.** Players write their own notes, in any length with line breaks, in three kinds of slots: a *Matchup note* (their champion vs a specific opponent), a *My champion note* (shared across all matchups for their champion), and a *Champion-you-face note* (shared across all games against a given champion). A one-click 3-line template is available for players who want structure.
- **Overlay display.** During the loading screen and the game, LanePin shows the relevant notes in a small, click-through window. *Pin* keeps it visible; *Peek* shows it only when the player presses a hotkey (default `Alt+M`).
- **Edit directly on the overlay.** Pressing `Alt+L` unlocks the overlay so the player can move/resize it and type into the note like a sticky note. `Ctrl+Enter` or `Alt+L` saves the text to a local file and re-locks the overlay to click-through. Editing is purely manual typing by the player.
- **Three presets.** ⭐ Recommended (Pin + Matchup and My champion notes), 🪶 Ultra-minimal (Peek + Matchup note only), 📚 Deep study (Pin + all three notes). Text size, opacity and hotkeys are customizable.
- **Post-game one-line note.** When the game ends, a small prompt lets the player add one line for that matchup. All data is stored in local JSON files on the player's PC.
- **Public sheet reader (optional).** The player can paste the URL of a **public** Google Sheet (CSV) or JSON pack that a community author chose to publish. LanePin displays it as read-only text with the author's name and patch label. No third-party content is bundled.

Everything LanePin shows is static text written by the player (or an author they chose). LanePin does not compute, predict, or recommend anything during the game.

## Monetization

- Free. No ads, no paid tiers, no subscriptions, no in-app purchases.
- No account or login.

---

## User Flow

1. Install LanePin (GitHub Releases beta now; Microsoft Store later) and launch it.
2. Choose a preset (⭐ Recommended is the default).
3. Write notes for a matchup, e.g. "Ahri vs Zed", plus optional My champion / Champion-you-face notes. (Optional) Paste a public Google Sheet CSV / JSON pack URL to add a read-only reference sheet.
4. Start a League of Legends game. When the Live Client Data API becomes available, LanePin reads the player's own champion and the lane opponent's champion and opens the matching notes. The player can switch the matchup manually with one click.
5. The notes are shown in a slim transparent overlay (Pin = always visible / Peek = shown on hotkey). Borderless window mode and second-monitor display are supported. To edit, the player presses `Alt+L`, types, and saves with `Ctrl+Enter` / `Alt+L`.
6. When the game ends, a 3-second one-line prompt appears. The line is appended to a local JSON file. The player can dismiss it.

**Trying it without the game:** press **Demo Match** (JP UI: 「LoLなしでテスト表示 (デモ開始)」) at the top right of the main window to simulate a matchup, then **End Demo (1-Line Popup)** (JP UI: 「デモ終了 (試合後メモ体験)」) to see the post-game prompt.

---

## API Usage

| Item | Usage |
|---|---|
| **Live Client Data API** (`https://127.0.0.1:2999/liveclientdata/allgamedata`) | **Yes — read-only, local only.** Polled every ~2.5 s while running. Used to read the active player's champion, the player list (champion names / positions) to determine the lane matchup, and to detect that the game has ended (the endpoint stops responding) so the post-game prompt can be shown. No other endpoint is called. |
| Riot Web APIs (`*.api.riotgames.com`, Match-V5, Summoner-V4, etc.) | **Not used.** No API key is embedded or required. |
| League Client (LCU) API | **Not used.** |
| Riot Sign-On (RSO) | **Not used.** |

### Certificate handling for `127.0.0.1:2999`

The game serves the Live Client Data API over HTTPS with a self-signed certificate. LanePin uses a **dedicated** HTTP client (`reqwest`) that accepts the self-signed certificate and is used **only** for the fixed URL `https://127.0.0.1:2999/liveclientdata/allgamedata`. The client that fetches user-entered public sheets is a completely separate instance with full, strict TLS verification, and it rejects non-HTTPS and loopback/localhost URLs. LanePin never adds, installs, or modifies anything in the Windows certificate store.

### Compliance statements

- **Read-only.** LanePin never sends any command to the game or the client.
- **No memory reading, no code injection, no DirectX/graphics hooks, no game-file modification.** The overlay is a separate always-on-top, click-through window drawn by WebView2.
- **No automation.** LanePin performs no in-game input of any kind. Overlay editing is text typed by the player into LanePin's own window.
- **No hidden-information features.** It does not track or display opponent summoner spell or ultimate timers, does not show any information that is not already visible to the player, and does not de-anonymize or look up other players.
- **No in-game decision-making or real-time advice.** It shows only notes that the player (or an author they chose) wrote. There are no predictions, alerts, or recommendations during play.
- **No external transmission of game data.** Data read from `127.0.0.1:2999` stays on the player's PC. There is no backend server. Crash/error details are written only to a local file (`%APPDATA%\com.lanepin.app\lanepin.log`) and never uploaded.
- **No account, no personal data collection, no ads, no trackers.**
- **Free to use.**
- The Riot Games "Legal Jibber Jabber" disclaimer is displayed on every page of the website (footer), in the Terms of Service, and in the app's **About** section (Settings tab).

---

## Reviewer quick summary (1 minute)

- Player-written matchup & champion notes (free text, 3 slots) shown in a small overlay, editable on the overlay by the player, plus a one-line post-game note.
- Only API: Live Client Data API on `127.0.0.1:2999`, read-only, local. Self-signed cert accepted only by a dedicated loopback client; external fetches use strict TLS.
- No Riot Web API, no LCU, no memory reading, no DirectX hooks, no automation.
- No opponent timer tracking, no real-time advice, no predictions.
- Free, no ads, no login, 100% local data.
- Test without the game: **Demo Match** → **End Demo** in the main window.
- Website, Privacy Policy, Terms of Service, and Riot disclaimer are published (URLs above).

## Riot disclaimer (as displayed)

> LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## Developer

- Publisher: independent developer, GitHub `wine-2`
- Contact: https://github.com/wine-2/lanepin/issues

---

## Before submitting

- [ ] GitHub Pages (or Cloudflare Pages) for `docs/` is live, and the three URLs above (website / privacy / terms) open without login. If the final domain differs, replace `https://wine-2.github.io/lanepin/` in this file.
- [ ] The v0.2.0 release is published at https://github.com/wine-2/lanepin/releases.
