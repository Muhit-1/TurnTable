# TurnTable audit — 23 December 2026

Reviewed with three skills: **unslop** (AI-look and craft), **impeccable** (technical audit: accessibility,
performance, responsive, theming, integrity) and **design-critique** (usability, hierarchy, consistency).
"Backend" here means the parts with no screen: the game engines' wiring (`useMatch`, `useGame`), the worker
bridge, saved data, and the build plugin that writes meta tags, the sitemap and the service worker.

Checked on the dev server at 1024 × 768 and 375 × 812 (phone emulation), all 26 game pages swept by script for
overflow, clipped text, missing headings and small tap targets. Baseline before changes: lint 0 errors /
37 warnings, typecheck clean, 593 tests passing.

Each finding is one line. **Fixed** means changed in this commit; **Kept** means looked at and left on purpose.

## Common to more than one skill

| # | Mistake | Found by | Status |
|---|---|---|---|
| C1 | Homepage player-name fields stretch to 1562 px (1005 px on a phone), so the whole homepage scrolls sideways | unslop · impeccable · critique | Fixed |
| C2 | "Vs Computer" is cut off ("Vs Compu") in the mode switch on every game page at laptop widths | unslop · impeccable · critique | Fixed |
| C3 | On phones the game title (the page's only `h1`) and the logo are both hidden, so a game page has no name and no heading | impeccable · critique | Fixed (on phones under 700 px tall it stays for screen readers only) |
| C4 | The result popup resets the board by itself after 3.2 s: the final position is lost and the time limit cannot be changed (WCAG 2.2.1) | impeccable · critique | Fixed |
| C5 | The last-move square and the winning line pulse forever instead of settling | unslop · impeccable | Fixed |
| C6 | Pieces, X/O marks and dice land with an overshooting bounce curve | unslop · impeccable | Fixed |
| C7 | Status lines shout: "wins!", "It's a draw!", "Nobody else should look!" across 25 games | unslop · critique | Fixed |
| C8 | "Or play the computer." repeats in italics on 23 of 26 homepage entries, and Chess says it twice | unslop · critique | Fixed |

## Backend

| # | Mistake | Status |
|---|---|---|
| B1 | If the computer's move search throws or returns nothing, the computer never moves and the game is stuck | Fixed |
| B2 | A crashed AI worker leaves the waiting move hanging for 20 s before the fallback runs (likely right after a deploy, when an old worker file is gone) | Fixed |
| B3 | An exception inside the worker's handler never replies, so the page also waits the full 20 s | Fixed |
| B4 | `useMatch` re-reads and parses the saved match from localStorage on every render | Fixed |
| B5 | Search-engine data says every game is for exactly 2 players, and the boot screen, manifest and package call it "two-player games" though seven games seat 2–4 | Fixed |
| B6 | Lint: a `let` that should be `const`, 11 non-null assertions in tests, 2 unused suppressions, 2 `!important` | Fixed (one `!important` kept with a reason: the reduced-motion override) |
| B7 | Lint: 21 "descending specificity" warnings in `notebook.css` | Kept: reordering 4,000 lines of cascade risks changing other games' looks; they are warnings, not errors |
| B8 | Ludo starts with all Bangla rules on, while the project guide says common rules are the default and Bangla rules are switches | Kept: the homepage line says "Bangla rules, pairs and all", so this needs your decision, not a silent change |

## unslop

| # | Mistake | Status |
|---|---|---|
| U1 | The homepage shows the wordmark twice: "TurnTable" in the top bar right above the giant "TurnTable" title | Fixed |
| U2 | Name-field placeholder ink is #b6bcc8 on paper (about 1.9 : 1), hard to read | Fixed |
| U3 | Headings at weight 800 | Kept: the thick pen title is the brand ("Pencil & Paper"), not template slop |
| U4 | Squared-paper grid background | Kept: it is the product's world (a maths notebook), not decoration |

## impeccable

| # | Mistake | Status |
|---|---|---|
| I1 | The tap-to-rename player name buttons are 22 px tall on every game page (target 44 px) | Fixed |
| I2 | The sound switch announces two things at once: its label flips between "Sound on/off" and it is also pressed/not pressed | Fixed |
| I3 | Reduced-motion rule names `.title path`, but the homepage underline is `.home-title path`, so it still animates | Fixed |
| I4 | Detector "side-tab border" hits (tic-tac-toe grid, battleship hulls, Scrabble tile edge) | Kept: false positives, these are board lines and tile thickness |
| I5 | Board cells under 32 px on 15 × 15 and 19 × 19 boards on phones | Kept: a full Go or Scrabble board cannot fit 44 px cells in 375 px; arrow keys and zoom cover it |

Score before: Accessibility 2 · Performance 3 · Responsive 2 · Theming 3 · Integrity 3 = **13 / 20 (Acceptable)**.
Score after: Accessibility 3 · Performance 3 · Responsive 3 · Theming 3 · Integrity 3 = **15 / 20 (Good)**.

## design-critique

| # | Mistake | Status |
|---|---|---|
| D1 | Chess pieces are pale pink and pale blue with a thin outline, so they fade into the hatched squares | Fixed |
| D2 | The Uno-style table names the hidden seat twice ("Player 2" tag and "Player 2 · 7 cards") | Kept: the tag is the shared seat label on every board; the line under it carries the card count |
| D3 | What works: one clear concept (notebook, two pens, tally scores), shape plus colour for every piece, keyboard play on every board, skip link, offline play | — |

## What changed, by file

- `src/styles/notebook.css` — C1, C2, C3, C5, C6, U1, U2, I1, I3, D1, and the `!important` lint fixes.
- `src/shared/components.tsx` — C4: the result popup stays until a choice is made: **New game** or **See the board**.
- `src/shared/useMatch.ts`, new `src/shared/useMatch.test.ts` — B1, B4.
- `src/shared/workerRpc.ts`, `src/shared/workerRpc.test.ts` — B2, B3, with tests for a crashed worker and a failing handler.
- `src/shared/TopBar.tsx` — I2.
- `src/home/Home.tsx`, `src/home/blurbs.ts`, `src/games/registry.ts` — C8, B5: a quiet "2–4 players · vs computer" line under each game, with the player count kept once in the registry (`maxPlayers`).
- `scripts/sitePlugin.ts`, `public/manifest.webmanifest`, `package.json` — B5.
- 25 game pages, `src/shared/PassGate.tsx` — C7.
- `src/games/war/engine.ts`, two test files, `src/shared/workerRpc.test.ts` — B6.

## Checked after the fixes

- `npm run lint`: 0 errors, 21 warnings (only B7). `npm run typecheck`: clean. `npm test`: 597 passing (4 new).
  `npm run build`: passes; Ludo's page now says 2–4 players to search engines, Chess says 2.
- Browser, 1024 × 768: homepage no longer scrolls sideways, one wordmark; Chess shows the full mode switch and
  darker piece outlines; a tic-tac-toe win opens the popup, it stays open, **See the board** keeps the winning
  line on screen. Connect 4 and Chess against the computer reply normally.
- Browser, 375 × 812, all 26 game pages by script: no sideways scroll, game title visible, name buttons 44 px.

Not touched: game rules, saved-data format (old saves still load), README.
