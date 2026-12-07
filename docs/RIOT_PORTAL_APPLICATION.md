# Riot Developer Portal — Product Registration Draft (LanePin v0.3.0)

> Copy-paste draft for the Riot Developer Portal "Register Product" form.
> Every statement below describes the v0.3.0 build. If a feature changes, update this file first.
> Written against the Riot Games General Policy (2025-05-29) and the Vanguard memory-protection notice (2026-10-06).
> Only the items in **[Before submitting](#before-submitting)** remain open.

---

## Product Name

LanePin

## Product URL (website)

https://wine-2.github.io/lanepin/ *(see checklist — confirm it is live)*

- Privacy Policy: https://wine-2.github.io/lanepin/privacy.html
- Terms of Service: https://wine-2.github.io/lanepin/terms.html
- Source / issue tracker: https://github.com/wine-2/lanepin (private repository; access can be granted to Riot reviewers on request)
- Beta downloads: https://github.com/wine-2/lanepin/releases

## Product Type / Game

- Game: League of Legends
- Type: Desktop application (Windows 10/11, Tauri 2.x / Rust + WebView2)
- Version: 0.3.0
- Distribution: GitHub Releases (Windows beta for testers) now; Microsoft Store (free) planned

## Short Description (1–2 sentences)

LanePin is a free Windows overlay that shows the player's own matchup and champion notes and lets them add a one-line note after each game. To open the right note it reads the official, read-only Live Client Data API on `127.0.0.1:2999` and, only if the player enables it, the local League Client's champion select session (read-only, limited to visible champion IDs and the player's own position).

## Full Description

LanePin is a personal study notebook for League of Legends players, displayed as a small overlay.

- **Free-text notes in three slots.** Players write their own notes, any length with line breaks, in three slots: a *Matchup note* (their champion vs a specific opponent), a *My champion note* (shared across all matchups for their champion), and a *Champion-you-face note* (shared across all games against a given champion). An optional 3-line template is available.
- **Overlay display.** During the game, LanePin shows the relevant notes in a small, click-through window. *Pin* keeps it visible; *Peek* shows it only when the player presses the display hotkey.
- **Notes on the pick screen (optional, v0.3.0).** If the player enables it in Settings, LanePin opens the note for the player's own pick and for enemy champions already visible during champion select. It is a convenience only: if the League Client data is unavailable, LanePin silently waits for the game and uses the Live Client Data API alone. See [API Usage](#api-usage).
- **Edit on the overlay.** Pressing `Ctrl+Shift+2` unlocks the overlay so the player can move/resize it and type into the note. `Ctrl+Enter` or `Ctrl+Shift+2` saves the text to a local file and returns the overlay to click-through. Editing is manual typing by the player.
- **Hotkeys (v0.3.0).** Defaults are `Ctrl+Shift+1` (show/hide overlay), `Ctrl+Shift+2` (edit/move overlay), `Ctrl+Shift+3` (switch note slot). Each key is registered independently through the standard Windows hotkey API, and the player can record a different key in Settings. Settings shows when a key is already taken by another app.
- **Three display presets.** Standard (Pin + Matchup and My champion notes), Minimal (Peek + Matchup note only), Detailed (Pin + all three notes). Text size, opacity and hotkeys are customizable.
- **Windows 11 style interface (v0.3.0).** Native fonts (Segoe UI Variable), a neutral dark palette and a single header row. No functional change to data access.
- **Post-game one-line note.** When the game ends, a small prompt lets the player add one line for that matchup. All data is stored in local JSON files on the player's PC.
- **Public sheet reader (optional).** The player can paste the URL of a **public** Google Sheet (CSV) or JSON pack that a community author chose to publish. LanePin displays it as read-only text with the author's name and patch label. No third-party content is bundled.

Everything LanePin shows is static text written by the player (or an author they chose). LanePin does not compute, predict, or recommend anything, either in champion select or in game.

## Monetization

- Free. No ads, no paid tiers, no subscriptions, no in-app purchases.
- No account or login.

---

## User Flow

1. Install LanePin (GitHub Releases beta now; Microsoft Store later) and launch it.
2. Choose a display preset (Standard is the default).
3. Write notes for a matchup, e.g. "Ahri vs Zed", plus optional My champion / Champion-you-face notes. (Optional) Paste a public Google Sheet CSV / JSON pack URL to add a read-only reference sheet.
4. (Optional) In champion select, if the pick-screen feature is on, LanePin shows the note for the player's pick and the enemy champions already visible on screen. The player can change the matchup by hand.
5. Start the game. When the Live Client Data API becomes available, LanePin reads the player's own champion and the lane opponent's champion and opens the matching notes. The player can switch the matchup manually with one click.
6. The notes are shown in a slim transparent overlay (Pin = always visible / Peek = shown on `Ctrl+Shift+1`). Borderless window mode and second-monitor display are supported. To edit, the player presses `Ctrl+Shift+2`, types, and saves with `Ctrl+Enter` / `Ctrl+Shift+2`.
7. When the game ends, a short one-line prompt appears. The line is appended to a local JSON file. The player can dismiss it.

**Trying it without the game:** use the demo button in the main window to simulate a matchup, then end the demo to see the post-game prompt.

---

## API Usage

| Item | Usage |
|---|---|
| **Live Client Data API** (`https://127.0.0.1:2999/liveclientdata/allgamedata`) | **Yes — read-only, local only, always used while a game is running.** Polled every ~2.5 s. Used to read the active player's champion and the player list (champion names / positions) to determine the lane matchup, and to detect that the game has ended (the endpoint stops responding) so the post-game prompt can be shown. |
| **League Client (LCU) API** — `GET https://127.0.0.1:<port>/lol-champ-select/v1/session` | **Yes — optional, read-only, local only.** Called only when the player has turned on the pick-screen feature (it can be turned off in Settings at any time). Only this one endpoint is called, only with `GET`. See the field list below. |
| Riot Web APIs (`*.api.riotgames.com`, Match-V5, Summoner-V4, etc.) | **Not used.** No API key is embedded or required. |
| Riot Sign-On (RSO) | **Not used.** |

### League Client (LCU) usage in detail

- **Endpoint:** `GET https://127.0.0.1:<port>/lol-champ-select/v1/session`. No other LCU endpoint is called, and LanePin never sends `POST`, `PUT`, `PATCH` or `DELETE` to the client.
- **Connection:** the port and local credentials are read from the League Client's own `lockfile` on the player's PC, as the client provides them for local tools. The credentials are used only for this request and are not stored in LanePin's data files or sent anywhere.
- **Fields extracted from the response (nothing else):**
  - **Local player only:** the local player's own `championId` (hovered or locked in) and `assignedPosition`. Hover state is used only for the local player's own entry.
  - **Enemy team:** the `championId` and `assignedPosition` of enemy champions that have already been picked and are displayed on the player's pick screen. The enemy `assignedPosition` is used only to match the lane opponent. Enemy `championPickIntent` (hover) values are not used, and entries with no picked champion (`championId` 0) are ignored.
- **All other fields are discarded:** every other field in the response, including summoner names, Riot IDs, PUUIDs, summoner/account IDs and any other identifier, is dropped right after parsing. LanePin does not display, save, log, or send any of them, and does not use them for any purpose. LanePin does not look up match history or ranks and has no dodge or lobby-analysis feature.
- **Fallback:** if the League Client is not running, the request fails, or the response format changes, LanePin stops using it silently (no error dialog, no retries that affect the client) and works from the Live Client Data API only once the game starts.
- **Storage / transmission:** player identifiers (names, Riot IDs, PUUIDs, etc.) and the lockfile password are never written to LanePin's data files or to `lanepin.log`, and nothing is sent off the device. The extracted values only select which of the player's own notes to display. The only League Client-derived information that may appear on disk is the resolved champion names and state transitions (`MATCH` lines) in the local diagnostic log `%APPDATA%\com.lanepin.app\lanepin.log`.

### Certificate handling for loopback endpoints

The game serves the Live Client Data API, and the League Client serves its local API, over HTTPS with self-signed certificates. LanePin uses a **dedicated** HTTP client (`reqwest`) that accepts these self-signed certificates and is used **only** for the fixed loopback URLs `https://127.0.0.1:2999/liveclientdata/allgamedata` and `https://127.0.0.1:<port>/lol-champ-select/v1/session`. The client that fetches user-entered public sheets is a completely separate instance with full, strict TLS verification, and it rejects non-HTTPS and loopback/localhost URLs. LanePin never adds, installs, or modifies anything in the Windows certificate store.

### Compliance statements

- **Read-only.** LanePin never sends any command to the game or the client.
- **No memory reading, no code injection, no DirectX/graphics hooks, no game-file modification.** LanePin only uses the local HTTPS interfaces listed above and does not rely on any game-memory access, which the 2026-10-06 memory-protection changes restrict. The overlay is a separate always-on-top, click-through window drawn by WebView2.
- **No automation.** LanePin performs no in-game or in-client input of any kind. Overlay editing is text typed by the player into LanePin's own window.
- **No hidden-information features.** It does not track or display opponent summoner spell, item or ultimate timers, does not show any information that is not already visible to the player, and does not de-anonymize or look up other players.
- **No in-game decision-making or real-time advice.** It shows only notes that the player (or an author they chose) wrote. There are no predictions, alerts, or recommendations in champion select or during play.
- **No external transmission of game data.** Data read from `127.0.0.1` stays on the player's PC. There is no backend server. Crash/error details and operational events (startup, hotkey registration status, window operations, API state changes including `MATCH` lines with resolved champion names) are written only to a local diagnostic log (`%APPDATA%\com.lanepin.app\lanepin.log`), which contains no player identifiers or lockfile credentials and is never uploaded.
- **No account, no personal data collection, no ads, no trackers.**
- **Free to use.**
- The Riot Games "Legal Jibber Jabber" disclaimer is displayed on every page of the website (footer), in the Terms of Service, and in the app's **About** section (Settings tab).

---

## Reviewer quick summary (1 minute)

- Player-written matchup & champion notes (free text, 3 slots) shown in a small overlay, editable on the overlay by the player, plus a one-line post-game note.
- In game: Live Client Data API on `127.0.0.1:2999`, read-only, local.
- Optional (v0.3.0, can be turned off): LCU `GET /lol-champ-select/v1/session`, read-only, local. Extracts only the player's own `championId` / `assignedPosition` and already-picked, displayed enemy `championId` / `assignedPosition` (no enemy `championPickIntent`). All other fields, including names, Riot IDs and PUUIDs, are discarded without being displayed, saved, logged or sent. No dodge support. Silent fallback to the Live Client Data API.
- No Riot Web API, no memory reading, no DirectX hooks, no automation, no opponent cooldown tracking, no real-time advice, no ads.
- Default hotkeys `Ctrl+Shift+1` / `Ctrl+Shift+2` / `Ctrl+Shift+3`, customizable.
- Free, no login, 100% local data.
- Test without the game: demo button in the main window.
- Website, Privacy Policy, Terms of Service, and Riot disclaimer are published (URLs above).

## Riot disclaimer (as displayed)

> LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## Developer

- Publisher: independent developer, GitHub `wine-2`
- Contact: https://github.com/wine-2/lanepin/issues

---

## Before submitting

- [ ] GitHub Pages (or Cloudflare Pages) for `docs/` is live, and the three URLs above (website / privacy / terms) open without login. If the final domain differs, replace `https://wine-2.github.io/lanepin/` in this file.
- [ ] The v0.3.0 release is published at https://github.com/wine-2/lanepin/releases.
- [ ] The v0.3.0 build matches the LCU description above: only `GET /lol-champ-select/v1/session`, a Settings toggle that stops all LCU requests, only the listed fields read, and silent fallback.
- [ ] The demo button label in the v0.3.0 UI is checked, and the exact EN / JP labels are added to "Trying it without the game" if reviewers need them.
