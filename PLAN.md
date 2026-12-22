# TurnTable — Project Plan

Browser-based collection of 26 two-player games (hot-seat, one device), plus optional AI opponents.
Stack: React 19 + TypeScript + Vite + Tailwind 4. Rules reference: `game-rules.txt`.

**Strategy:** mechanics first (headless, fully tested, ugly-but-functional UI), then one polish pass over the UI.
Each game is a self-contained module, so Phase 3 can restyle a game without touching its logic.

Legend: `[x]` done · `[ ]` to do

---

## Phase 1 — Foundation & Architecture  (status: 12/12 ✅ complete)

Goal: decide the shape once, so the 26 games are copy-paste-consistent instead of 26 one-offs.

- [x] Fix per-game folder convention: `src/games/<id>/{engine.ts, ai.ts?, <Game>.tsx, main.tsx}`
- [x] Pure-logic rule: `engine.ts` has no React/DOM imports (immutable state in, new state out) → testable and reusable
- [x] Shared `GameEngine` interface: `initialState()`, `legalMoves(state)`, `applyMove(state, move)`, `getStatus(state)` → playing / won / draw
- [x] Shared `src/shared/` kit: `useGame` hook (state + undo/redo + reset), turn banner, scoreboard, mode toggle, controls, rules panel (game-over dialog and player-name inputs deferred to Phase 3 UI)
- [x] Registry file `src/games/registry.ts` (id, title, category, ready flag, rules text, video link) — drives homepage, routing, and vite inputs
- [x] Vite: auto-generate multi-page `input` from the registry (no hand-edited entry per game)
- [x] Add Vitest + first tests for Connect 4 logic (win detection, full column, draw)
- [x] Add lint/format (Biome — typescript-eslint doesn't support TypeScript 7 yet) + `npm run typecheck` + `npm test` scripts
- [x] GitHub Actions CI: typecheck, lint, test, build on every push/PR
- [x] Migrate Tic-Tac-Toe from standalone HTML to the React/TS structure
- [x] README: how to run, how to add a new game (checklist), folder layout
- [x] Game-selection homepage reads from the registry (basic, unstyled is fine)

---

## Phase 2 — Game Mechanics (all 26 games)  (status: 26/26 games + all cross-cutting items ✅ complete)

Goal: every game is fully playable and rule-correct with plain UI. Each game is "done" only when:
rules implemented per `game-rules.txt` · win/draw/end detection · invalid moves rejected · unit tests pass · hot-seat playable end to end · rules + video link reachable from the game page.

### 2A — Classic abstract strategy
- [x] Tic-Tac-Toe (React port, tests, minimax AI, undo)
- [x] Connect 4 (engine, tests, AI, undo/redo)
- [x] Chess (full rules verified with perft on 5 reference positions; SAN move list; alpha-beta AI with 3 difficulty levels running in a Web Worker; draws applied automatically: stalemate, insufficient material, threefold repetition, 50-move)
- [x] Checkers / Draughts (forced captures, multi-jump, kings, 40-move draw, alpha-beta AI)
- [x] Reversi / Othello (flips, forced pass, end detection, alpha-beta AI)
- [x] Gomoku (freestyle 5+ or exactly-five rule, heuristic AI)
- [x] Go (9/13/19 boards, captures, no-suicide, positional superko, area scoring with 7.5 komi, Monte Carlo tree search AI with 3 levels in a Web Worker)
- [x] Dots and Boxes (3x3 to 6x6 boards, extra turns, chain-aware AI)
- [x] Nim (normal + misère toggle, nim-sum AI)
- [x] Nine Men's Morris (placing / moving / flying phases, mills, 100-ply quiet draw, AI)
- [x] Quarto (give/place turns, 10 lines, AI avoids handing over winning pieces)
- [x] Hex (11x11, swap rule, shortest-path AI)
- [x] Mancala / Kalah (captures, extra turns, alpha-beta AI)

### 2B — Dice & movement
- [x] Backgammon (full rules incl. bar, hitting, bearing off, must-use-both-dice and larger-die rules, doubles, doubling cube, gammon and backgammon scoring; heuristic AI)
- [x] Ludo (52-square loop, sixes give extra rolls, 3-six forfeit, captures, exact home roll, AI)
- [x] Snakes and Ladders (classic 100-square board, exact finish, seeded dice)
- [x] Yahtzee (seeded dice, holds, upper bonus, extra-Yahtzee bonus + forced joker rule, computer opponent)

### 2C — Hidden-info / pass-and-look-away
- [x] Battleship (placement + random fleet, pass-the-device gate, hunt/target AI)
- [x] Hangman (hidden secret entry for 2 players or random word vs computer, alternating roles)

### 2D — Card-style
- [x] War (seeded deal, 3-down wars, 2000-flip stalemate cap)
- [x] Go Fish (books, empty-hand refill, pass-the-device gate, AI)
- [x] Uno-style matching (108-card deck, 2-player skip/reverse, draw-then-play, AI)
- [x] Memory / Concentration (6/8/12 pairs, memory-limited AI)

### 2E — Party / word
- [x] Rock Paper Scissors (best of 3/5, hidden pass-the-device throw, random CPU)
- [x] Scrabble-style word building (270k-word dictionary vendored and lazy-loaded, full scoring with premiums/blanks/bingo, exchange/pass/end rules, move-generator AI)
- [x] 20 Questions / word-guessing (hot-seat with hidden secret, or computer guesses from a 54-item database)

### 2F — Cross-cutting mechanics (added: things you didn't list)
- [x] Undo / redo for turn-based board games (`useGame`)
- [x] Seedable RNG utility shared by dice/card games (`src/shared/rng.ts`)
- [x] Reusable deck/shuffle utility (`src/shared/deck.ts`)
- [x] AI opponents where reasonable (vs-computer mode in every game that has choices; hidden-information games use pass-the-device)
- [x] Difficulty levels easy/medium/hard for every game with a computer opponent that makes real choices (search depth, memory span, shots strategy, roll count, or random-move rate; remembered per game; Rock Paper Scissors, War and Snakes and Ladders have no choices to weaken)
- [x] Run AI in a Web Worker so Chess/Go search never freezes the UI (`src/shared/workerRpc.ts`, with main-thread fallback)
- [x] Game-state save/resume in `localStorage` (position, mode, scores and settings such as board size/variant; the last 40 undo steps are saved too; Hangman and 20 Questions are not saved so a hidden word is never stored)
- [x] Per-game rules panel + embedded "how to play" video link from `game-rules.txt`
- [x] Integration test per game: `src/games/playthrough.test.ts` plays a complete game for every game in the registry, checks the computer at all 3 levels, and checks states survive JSON; it fails if a registered game has no harness entry

---

## Phase 3 — UI/UX Polish & Release  (status: 16/16)

> Design reference: `design/mock-v4/index.html` ("Pencil & Paper"), built into the app in `src/styles/notebook.css`.

Goal: make it feel like one product. Because Phase 1–2 isolate logic from rendering, this was mostly restyling components.

### Design system
- [x] Design tokens (paper, pens, fonts) as CSS variables in `src/styles/notebook.css`, the single stylesheet
- [x] Paper styles (squared, lined, dotted, plain) chosen from the menu
- [x] Shared components restyled: buttons, turn banner, scoreboard, mode toggle, controls, board frame, rules dialog (`.gp-modal`), toast and end-of-game popup (`src/shared/notify.ts`)
- [x] Redesign homepage: category filters, search, "recently played", animated cards, table-colour picker

### Per-game graphics
- [x] Board/piece art for all 26 games (wooden frames, gems/stones/checkers, felt/paper boards, card faces and backs, pip dice, letter tiles)
- [x] Animations: pieces pop in, discs flip and drop, cards flip/deal, dice tumble, last-move and win glow
- [x] Sound effects + mute toggle (soft "tong" per move, win chime; mute remembered, `m` key)

### Quality & accessibility
- [x] Responsive layouts: every game checked at 390px (no sideways scroll; fixed-size boards shrink to fit) and the shell at 1920px; boards scale up on large screens
- [x] Keyboard navigation + visible focus on every game (arrow keys move between squares, skip link, `?` rules, `m` sound)
- [x] Screen-reader labels, live region announcing turn changes and results (`role="status"` turn line), labelled dialog, landmarks
- [x] Color-blind-safe piece colors (every gem also carries a shape: ring, diamond, cross, square)
- [x] `prefers-reduced-motion` respected (new animations and the homepage previews; the original single-step card hovers stay)

### Release
- [x] Performance: one bundle per page, app shell + non-blocking CSS, Lighthouse (mobile, simulated slow 4G) 94–100 on the homepage and nearly every game; Scrabble is lower (about 57) because its 2.7 MB word list must be downloaded
- [x] SEO/meta tags, favicon, social preview image, sitemap/robots, JSON-LD, PWA manifest, offline service worker that precaches the whole site
- [x] Deploy: `.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages on every push to `main` (enable Settings → Pages → Source: GitHub Actions once)

---

### After release
- [x] Ludo as played in Bangladesh: cross-shaped board, 2–4 players (or two colours each), pairs (জোড়), capture bonus, three-sixes rule, two-out-to-capture, play on for places; each Bangla rule can be switched off
- [x] Full official rules and 2–4 players for Uno-style (UNO call and catch, Wild Draw Four challenge, first-card effects, points to 500), Go Fish (7 or 5 cards, ask any player), Snakes and Ladders (six rolls again, three sixes pass), Yahtzee, Scrabble-style and Memory
- [x] The same Undo / Redo / Restart controls on every game; readable text inside boards on phones
- [x] Player names: in a two-player game, click a name on the scoreboard to change it (shared by every game)
- [x] A crash shows a "start a new game" screen instead of a blank page (`src/shared/mount.tsx`)
- [x] Every game page has a render test (`src/games/ui.smoke.test.tsx`)

## Backlog / Maybe later (not scheduled)
- Browser end-to-end tests (Playwright)
- Online multiplayer (WebSocket or WebRTC)
- Stats and win/loss history per player
- Replay viewer (Chess already copies the game as PGN)
- Localization (i18n)
- Tutorial mode with guided first game

---

## Suggested order inside Phase 2
Easy → hard so the shared kit gets proven early:
Tic-Tac-Toe → Connect 4 → Nim → Rock Paper Scissors → Gomoku → Hex → Reversi → Mancala → Dots and Boxes → Hangman → Memory → War → Snakes and Ladders → Yahtzee → Checkers → Quarto → Nine Men's Morris → Ludo → Go Fish → Uno-style → Battleship → Backgammon → Scrabble-style → 20 Questions → Chess → Go
