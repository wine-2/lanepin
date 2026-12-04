# Riot Developer Portal — Product Registration Draft (LanePin)

> Copy-paste draft for the Riot Developer Portal "Register Product" form.
> Fill in the `TODO` items (URLs after GitHub Pages / Cloudflare Pages is live) before submitting.
> Keep every statement below true to the shipped build. If a feature changes, update this file first.

---

## Product Name

LanePin

## Product URL (website)

`TODO: https://wine-2.github.io/lanepin/` (this repository's `docs/index.html`)

- Privacy Policy: `TODO: https://wine-2.github.io/lanepin/privacy.html`
- Terms of Service: `TODO: https://wine-2.github.io/lanepin/terms.html`
- Source / issue tracker: https://github.com/wine-2/lanepin

## Product Type / Game

- Game: League of Legends
- Type: Desktop application (Windows 10/11, Tauri 2.x / Rust + WebView2)
- Distribution: Microsoft Store (signed MSIX), free

## Short Description (1–2 sentences)

LanePin is a free, lightweight Windows overlay that shows the player's own pre-written matchup notes (up to three lines per champion matchup) and lets them add a one-line note after each game. It uses only the official, read-only Live Client Data API on `127.0.0.1:2999` to open the right note automatically.

## Full Description

LanePin is a personal study notebook for League of Legends players, displayed as a small overlay.

- Players write short notes for champion matchups **before** they play (e.g., "things I want to remember for this matchup").
- During the loading screen and the game, LanePin shows the note for the current matchup in a small, click-through window. Pin mode keeps it visible; Peek mode shows it only while a hotkey is held.
- When the game ends, a small prompt lets the player add one line to their journal. All data is stored in local JSON files on the player's PC.
- Optionally, the player can paste the URL of a **public** Google Sheet (CSV) or JSON pack that a community author chose to publish. LanePin displays it as read-only text with the author's name and patch label. No third-party content is bundled.

Everything LanePin shows is static text written before the game started. It does not compute, predict, or recommend anything during the game.

## Monetization

- Free. No ads, no paid tiers, no subscriptions, no in-app purchases.
- No account or login.

---

## User Flow

1. Install LanePin from the Microsoft Store and launch it.
2. (Optional) Open the notes editor and write up to 3 lines for a matchup, e.g. "Ahri vs Zed".
3. (Optional) Paste a public Google Sheet CSV / JSON pack URL to add a read-only reference sheet.
4. Start a League of Legends game. When the Live Client Data API becomes available, LanePin reads the player's own champion and lane opponent's champion and opens the matching note. The player can switch the matchup manually with one click.
5. The note is shown in a slim transparent overlay (Pin = always visible / Peek = visible while a hotkey is held). Borderless window mode and second-monitor display are supported.
6. When the game ends, a 3-second one-line prompt appears. The line is appended to a local JSON file. The player can dismiss it.

---

## API Usage

| Item | Usage |
|---|---|
| **Live Client Data API** (`https://127.0.0.1:2999/liveclientdata/*`) | **Yes — read-only, local only.** Used to read the active player's champion, the player list (champion names / positions) to determine the lane matchup, and game-end events to show the post-game prompt. |
| Riot Web APIs (`*.api.riotgames.com`, Match-V5, Summoner-V4, etc.) | **Not used.** No API key is embedded or required. |
| League Client (LCU) API | **Not used.** |
| Riot Sign-On (RSO) | **Not used.** |

### Compliance statements

- **Read-only.** LanePin never sends any command to the game or the client.
- **No memory reading, no code injection, no DirectX/graphics hooks, no game-file modification.** The overlay is a separate always-on-top, click-through Win32 window drawn by WebView2.
- **No automation.** LanePin performs no in-game input of any kind.
- **No hidden-information features.** It does not track or display opponent summoner spell or ultimate timers, does not show any information that is not already visible to the player, and does not de-anonymize or look up other players.
- **No in-game decision-making or real-time advice.** It shows only static notes that the player (or an author they chose) wrote before the game. There are no predictions, alerts, or recommendations during play.
- **No external transmission of game data.** Data read from `127.0.0.1:2999` stays on the player's PC. There is no backend server.
- **No account, no personal data collection, no ads, no trackers.**
- **Free to use.**
- The Riot Games "Legal Jibber Jabber" disclaimer is displayed on the website footer and Terms of Service, and inside the app's About screen. `TODO: confirm the About screen in the submitted build shows it.`

---

## Reviewer quick summary (1 minute)

- Static, player-written matchup notes shown in a small overlay + a one-line post-game journal.
- Only API: Live Client Data API on `127.0.0.1:2999`, read-only, local.
- No Riot Web API, no LCU, no memory reading, no DirectX hooks, no automation.
- No opponent timer tracking, no real-time advice, no predictions.
- Free, no ads, no login, 100% local data.
- Website, Privacy Policy, Terms of Service, and Riot disclaimer are published (URLs above).

## Riot disclaimer (as displayed)

> LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## Developer

- Publisher: independent developer, GitHub `wine-2`
- Contact: https://github.com/wine-2/lanepin/issues
