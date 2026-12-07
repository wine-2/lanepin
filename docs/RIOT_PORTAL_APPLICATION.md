# Riot Developer Portal — Product Registration Package (LanePin v0.4.1)

> Copy-paste ready draft for the Riot Developer Portal **"Register Product"** form (**Production** product tier — required by Riot's League of Legends Game Policy for all player-facing products, even when no Riot Web API key is used).
> Verified 100% against the actual **LanePin v0.4.1** codebase (`src/`, `src-tauri/`), Riot General Policies, Legal Jibber Jabber §6, and the 2026-10-06 game memory-access policy.

---

## 0. CRITICAL DECISION MEMO — LCU Champ-Select Feature Alignment (Read Before Submitting!)

**Codebase audit fact (2026-12-08, commit `0271e41` / v0.4.1):**
The current v0.4.1 binary **DOES include** `src-tauri/src/lcu_client.rs` (optional League Client champ-select detection via `GET https://127.0.0.1:<port>/lol-champ-select/v1/session`), with:
- **Default value:** `enable_champ_select_detection: false` (`src-tauri/src/models.rs:209-211, 266`, verified by unit tests in `models.rs:697` and `storage.rs:516, 631`).
- **Behavior when OFF (default):** `src-tauri/src/lib.rs:1116` never reads `lockfile` and never connects to `127.0.0.1:<port>`.
- **Behavior when opted IN:** Reads `lockfile` locally, sends read-only `GET /lol-champ-select/v1/session`, deserializes ONLY `localPlayerCellId`, `myTeam[].{cellId, championId, championPickIntent, assignedPosition}`, and `theirTeam[].{cellId, championId, assignedPosition}` (enemy `championPickIntent` ignored; `summonerName`/`riotId`/`puuid`/`accountId` are not even fields on the struct and are discarded; `lockfile.password` is redacted in `Debug` and never persisted/logged).

**NON-NEGOTIABLE RULE:** Whatever ships in the submitted binary **MUST** match the Riot Portal application and Privacy Policy 100%. Never submit a form claiming *"Does NOT use LCU"* while `lcu_client.rs` is compiled and toggleable in the binary!

| Choice | Pros | Risks / Trade-offs | Required Action Before Submission |
|---|---|---|---|
| **Option A: Keep opt-in LCU (`default = false`) and disclose it honestly** *(Default text in §§1–6 below)* | Zero code changes needed to v0.4.1; preserves pick-screen preview for users who opt in; 100% honest and policy-minimized (no player IDs, read-only, opt-in). | LCU (`lockfile` + undocumented local client API) can attract extra Riot reviewer scrutiny or follow-up questions compared to pure Live Client Data API apps, and adds local file-path reads (`C:\Riot Games\...\lockfile`, `C:\ProgramData\Riot Games\...`) to Microsoft Store `runFullTrust` review. | Submit using the exact text in **§§1–6** below (already 100% aligned with v0.4.1 + `docs/privacy.html`). |
| **Option B (Recommended if prioritizing fastest Riot + MS Store v1 approval): Disable LCU in the Store/Riot v1 build via Cargo feature flag** | Pure **Live Client Data API (`127.0.0.1:2999`) ONLY** — 100% official documented Game Client API, zero undocumented LCU/lockfile access, zero external file reads outside MSIX package folder. Cleanest possible first-pass review for both Riot and Microsoft Store. | Users do not get automatic pick-screen detection in v1 (manual selection + automatic in-game Live Client Data detection remain full-featured). Can be proposed as a later update once approved. | Gate `lcu_client` behind an off-by-default feature flag (e.g. `--no-default-features` / `#[cfg(feature = "lcu-champ-select")]`) + hide Settings checkbox in Store build, update `docs/privacy.html` §3, and paste **Appendix B (Live Client Data API Only)** into the Riot Portal form. |

---

## 1. Product Registration Fields (Option A — Exact Match to v0.4.1 Codebase)

### Product Name
`LanePin`

### Registration Tier
**Production** *(Publicly distributed free Windows desktop companion app. Note upfront: **No Riot Web API key is requested or used** — registering for product compliance review under Riot's League of Legends Game Policy.)*

### Product URLs
- **Website (Landing Page):** `https://wine-2.github.io/lanepin/`
- **Privacy Policy:** `https://wine-2.github.io/lanepin/privacy.html`
- **Terms of Service:** `https://wine-2.github.io/lanepin/terms.html`
- **Support Page:** `https://wine-2.github.io/lanepin/support.html`
- **Downloads:** `https://github.com/wine-2/lanepin/releases/latest` *(Windows x64 installer now; Microsoft Store MSIX package planned)*
- **Source / Issue Tracker:** `https://github.com/wine-2/lanepin` *(private repository; read access can be granted to Riot reviewers on request)*

### Product Type / Game
- **Game:** League of Legends
- **Platform:** Windows 10 (build 19041+) / Windows 11 (64-bit desktop app built with Tauri 2 / Rust + Microsoft Edge WebView2)
- **Version:** `0.4.1`
- **Monetization:** Free. No ads, no paid tiers, no subscriptions, no in-app purchases, no sponsorships, no account/login.

---

## 2. Short Description (1–2 sentences)

```text
Note: LanePin does NOT request or use a Riot Web API key. It is a free, local-only Windows desktop note-taking overlay that displays the player's own champion/matchup notes using Riot's official, read-only local Live Client Data API (127.0.0.1:2999) and an optional, off-by-default local read-only champ-select lookup.
```

---

## 3. Full Description (Copy-Paste Ready)

```text
IMPORTANT NOTE ON API KEYS:
LanePin does NOT request or use a Riot Web API key (no calls to *.api.riotgames.com and no Riot Sign-On). We are registering LanePin as a Production product to comply with Riot Games' League of Legends Game Policy for player-facing desktop companion apps.

SUMMARY:
LanePin is a lightweight, free personal notebook overlay for League of Legends on Windows. Players write their own matchup and champion notes before or after games, organized into three color-coded slots:
1. Matchup note (my champion vs a specific opposing champion)
2. Enemy Counterplay note (shared across all matches against a given enemy champion)
3. My Champion note (shared across all matches playing my champion)

During a match, LanePin displays the player's own notes for the current lane matchup in a small, click-through transparent overlay placed along the right-middle edge of the screen. Players can also import publicly available one-trick (OTP) matchup guide sheets (Google Sheets CSV) that they choose and have permission to use, shown read-only with the author's name and patch label. No third-party sheets are bundled.

Everything displayed by LanePin is static text written by the player (or an author they chose). LanePin does not compute, predict, alert, or recommend anything during champion select or in-game play.

DATA SOURCES (100% LOCAL & READ-ONLY):
1. Live Client Data API — GET https://127.0.0.1:2999/liveclientdata/allgamedata (official Game Client API, read-only, localhost only, polled every ~2.5 s while a match is running).
   - Reads ONLY activePlayer identification (to find the local player in allPlayers), allPlayers[].{championName, position, team}, and gameData.gameTime.
   - Used strictly to open the player's own note for the current lane matchup and to detect match end (when the endpoint stops responding) so a one-line post-game note prompt can appear.
   - Notes are keyed strictly by champion names — never by summoner name, Riot ID, or PUUID.
2. Optional League Client (LCU) Champ-Select Lookup — GET https://127.0.0.1:<port>/lol-champ-select/v1/session (DISABLED BY DEFAULT; strictly opt-in under Settings).
   - When disabled (default), LanePin never reads League's lockfile and makes zero LCU requests.
   - When explicitly enabled by the player and not currently in-game, LanePin reads the local lockfile and sends read-only GET requests to /lol-champ-select/v1/session ONLY. No other LCU endpoint is called, and no POST/PUT/PATCH/DELETE requests exist.
   - Deserializes ONLY localPlayerCellId, the local player's own championId/championPickIntent/assignedPosition, and already-picked visible enemy championId/assignedPosition (enemy hovers are ignored; summonerName, riotId, puuid, accountId, and match history fields are not deserialized and are immediately discarded — never displayed, saved, logged, or sent).
   - Lockfile password is redacted in debug output and never written to disk or logs.
   - If the League Client is unavailable or changes, LanePin silently falls back to the in-game Live Client Data API.
3. Static Champion Catalog: Champion names and IDs (derived from Riot's Data Dragon static reference data) are bundled offline inside the app binary. LanePin makes zero runtime calls to Data Dragon or Riot Web APIs.
4. Optional User-Entered Public Sheets: Standard HTTPS GET strictly to a public CSV/Google Sheet URL only when the user pastes a URL and clicks Import/Refresh (isolated strict-TLS HTTP client that rejects non-HTTPS and loopback/localhost URLs).

GAME INTEGRITY & POLICY COMPLIANCE (POST-2026-10-06):
- Zero game memory reading, zero DLL/code injection, zero DirectX or graphics hooks, zero game-file modification. Fully compliant with Riot's October 6, 2026 game memory-access restrictions.
- Independent click-through transparent desktop window (standard Win32 WS_EX_LAYERED / WS_EX_TRANSPARENT / WS_EX_TOPMOST over Borderless/Windowed mode).
- Zero input automation or key injection. Optional global hotkeys (default Ctrl+Shift+1/2/3) use only Windows' standard RegisterHotKey API (no WH_KEYBOARD_LL keyboard hook, no keystroke recording).
- Zero enemy ability, ultimate, or summoner spell cooldown tracking — neither automated nor manual timers exist anywhere in the app.
- Zero information unavailable to the player in the client.
- Zero automated coaching, real-time advice, alerts, or power-spike notifications based on live game state.
- Zero player de-anonymization, lobby scouting, dodge assistance, or MMR/ELO estimation.
- Zero ads in-game, on loading screens, in Riot Client, or anywhere in the app.

PRIVACY & LOCAL-FIRST ARCHITECTURE:
- No backend server, no account, no login, no telemetry, no analytics, no crash uploads, no built-in auto-updater.
- All user notes and settings stay strictly on the user's PC in local JSON (lanepin-data.json) plus a size-capped local diagnostic log (lanepin.log, max 512 KiB, containing no note text, no player identifiers, and no lockfile credentials).

DISTRIBUTION & DISCLOSURES:
- Distribution: Free Windows desktop app (GitHub Releases now; Microsoft Store MSIX planned).
- Website: https://wine-2.github.io/lanepin/ (includes Privacy Policy, Terms of Service, Support page, Riot General Policies disclaimer, and Legal Jibber Jabber §6 notice).
- In-app disclaimer: Displayed under Settings > About.
```

---

## 4. User Flow (Reviewer Guide)

1. User installs and launches LanePin (Windows 10/11). On first launch, a 3-step visual guide explains Borderless video mode, the 3 note slots, and optional shortcuts.
2. Before playing, the user picks champions (English or Japanese Hiragana/Katakana search) and writes personal notes in the Matchup (Gold), Enemy Counterplay (Rose), and My Champion (Blue) slots. Optionally, the user imports a public Google Sheet (CSV) URL or JSON note pack.
3. *(Optional, off by default)* If the user enabled "Champ Select auto-detection" in Settings, LanePin reads only their pick and already-picked visible enemy champions during champion select to pre-display their matching note.
4. When a League of Legends match starts, LanePin detects the active match via `https://127.0.0.1:2999/liveclientdata/allgamedata` (official Live Client Data API) and shows the user's matching notes in a small click-through overlay along the right-middle edge (auto-translucent if no notes are saved). The user can switch lane-swap opponents manually in one click.
5. When unlocked (via main window button or `Ctrl+Shift+2`), the user can manually type edits into LanePin's own window, adjust opacity, or reposition/resize the overlay, then re-lock to click-through.
6. When the match ends (Live Client Data API stops responding), a small one-line prompt lets the user record one takeaway locally into `lanepin-data.json`.

**Testing without League of Legends:** Click **"Demo"** (JP: **"デモ表示"**) in the top header or under Settings > Demo to load a simulated matchup (`Renekton vs Sett`) and inspect the overlay, inline editing, and 1-click lane swap. Click **"End Demo"** (JP: **"デモ終了"**) to preview the post-game one-line prompt.

---

## 5. API & Network Matrix (100% Code-Verified)

| Endpoint / Source | Code Location | Used? | Details |
|---|---|---|---|
| `https://127.0.0.1:2999/liveclientdata/allgamedata` | `src-tauri/src/live_client.rs` | **Yes (in-game, read-only, localhost)** | Official Riot Live Client Data API. Polled every 2.5 s. Reads only active player match + champion names/positions/team + `gameTime`. |
| `https://127.0.0.1:<port>/lol-champ-select/v1/session` | `src-tauri/src/lcu_client.rs` | **Optional (OFF by default, opt-in, read-only, localhost)** | Controlled by `enable_champ_select_detection` (`false` default). Never runs in-game or in demo mode. Extracts only `championId`/`assignedPosition` (local pick intent + visible picked enemies). Zero player identifiers deserialized. |
| User-entered public HTTPS CSV / Google Sheet URL | `src-tauri/src/fetcher.rs` | **User-initiated only** | Isolated strict-TLS client; rejects non-HTTPS and loopback/localhost hosts. |
| Data Dragon (`ddragon.leagueoflegends.com`) | `src/lib/champions.ts`, `src-tauri/src/champion_ids.rs` | **Offline static bundle only** | Zero runtime requests; static champion names/IDs bundled in binary. |
| Riot Web APIs (`*.api.riotgames.com`), RSO | — | **Never used** | No API key embedded or requested. |
| Telemetry / Analytics / Updater / Ads | — | **Never used** | Zero external tracking or updater crates in `Cargo.toml` / `package.json`. |

---

## 6. Required Disclaimers (Verified Live on Website & In-App)

- **Riot General Policies standard disclaimer** (displayed on every page footer of `docs/`, in `docs/terms.html`, and in `Settings > About`):
  > LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
- **Legal Jibber Jabber §6 notice** (displayed on every page footer of `docs/` and in `docs/terms.html`):
  > LanePin was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.

## 7. Developer Contact

- **Developer:** Independent developer (`wine-2`)
- **Email:** `kukubb13251@gmail.com`
- **Issue tracker:** `https://github.com/wine-2/lanepin/issues`

---

## Appendix B: Alternate Riot Application Text — If Option B (LCU Feature-Flagged OFF) Is Chosen

> Use ONLY if the submitted binary disables `lcu_client` at compile time and removes the Champ Select toggle from Settings & `docs/privacy.html`.

```text
Data sources:
- Uses ONLY Riot Games' official, documented local Live Client Data API (https://127.0.0.1:2999/liveclientdata/allgamedata) to know which champions are in the current match and when the match ends.
- Does NOT use a Riot Web API key, Riot Sign-On, the League Client API (LCU), lockfile reading, game memory reading, DLL injection, DirectX hooks, or input automation.
- Static champion names/IDs derived from Data Dragon are bundled offline inside the binary (zero runtime requests to Data Dragon).
- External HTTPS requests occur strictly when the user explicitly imports a public Google Sheet (CSV) URL they enter.
```

---

## Pre-Submission Checklist

- [ ] Confirm `https://wine-2.github.io/lanepin/`, `/privacy.html`, `/terms.html`, `/support.html` are live (HTTP 200) without login.
- [ ] Decide **Option A** (keep opt-in LCU `default=false` and submit §§1–6 as written) vs **Option B** (disable LCU in v1 build via feature flag and switch to Appendix B + update `privacy.html`).
- [ ] Confirm `v0.4.1` release is published on `https://github.com/wine-2/lanepin/releases`.
- [ ] Confirm `127.0.0.1:2999` TLS certificate pinning (`riotgames.pem`) status matches the build submitted.
- [ ] Record Riot Developer Portal Product ID / status here after submission: `________`.
