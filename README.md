# TurnTable

**26 board, card and dice games in the browser, drawn in pen on notebook paper.**
Play with friends on one screen, or against the computer. No sign-up, no server, works offline.

**Play it:** https://muhit-1.github.io/TurnTable/

![The TurnTable homepage: a notebook page with a doodle for every game](docs/screenshots/home.jpg)

## The games

| Kind | Games |
|---|---|
| Strategy | Tic-Tac-Toe · Connect 4 · Chess · Checkers · Reversi · Gomoku · Go · Dots and Boxes · Nim · Nine Men's Morris · Quarto · Hex · Mancala |
| Dice | Backgammon · Ludo · Snakes and Ladders · Yahtzee |
| Hidden information | Battleship · Hangman |
| Cards | War · Go Fish · Uno-style · Memory |
| Party and words | Rock Paper Scissors · Scrabble-style · 20 Questions |

Every game follows its standard published rules, not a cut-down version. For example:
- Chess has castling, en passant, promotion and every draw rule.
- Backgammon has the doubling cube and gammons.
- Ludo can be played with the Bangladeshi rules, each one a switch you can turn on or off.
- Uno has the "UNO!" call and the Wild Draw Four challenge.

The full rules for each game are in [`game-rules.txt`](game-rules.txt) and in the **?** button on every game page.

## Screenshots

| | |
|---|---|
| ![Chess with pencilled ranks and files](docs/screenshots/chess.jpg) | ![Ludo for four players](docs/screenshots/ludo.jpg) |
| **Chess**: pencilled ranks and files, lit moves, a move list you can copy as PGN | **Ludo**: two to four players, with Bangladeshi house rules |
| ![Uno-style on a round table](docs/screenshots/uno.jpg) | ![Go Fish on a round table](docs/screenshots/go-fish.jpg) |
| **Uno-style**: a round table that takes the colour in play; drag a card onto the pile | **Go Fish**: your hand grouped by rank; tap a player or drag the cards onto them to ask |
| ![Scrabble-style board with the rack under it](docs/screenshots/scrabble.jpg) | ![Battleship sea charts](docs/screenshots/battleship.jpg) |
| **Scrabble-style**: drag tiles from the rack onto the board; every word is checked as you go | **Battleship**: pencilled sea charts with hits and misses marked in pen |
| ![Quarto board and pieces](docs/screenshots/quarto.jpg) | ![Rock Paper Scissors with drawn hands](docs/screenshots/rock-paper-scissors.jpg) |
| **Quarto**: drag the piece you give to the hand-over spot | **Rock Paper Scissors**: drawn hand signs |

On a phone the page scrolls and the board takes the full width:

<p>
  <img src="docs/screenshots/phone-chess.jpg" alt="Chess on a phone" width="260">
  &nbsp;
  <img src="docs/screenshots/phone-uno.jpg" alt="Uno-style on a phone" width="260">
</p>

## Features

- **Two ways to play:** same device (players take turns on one screen, with a pass-the-device screen for games with hidden cards) or **against the computer** at easy, medium or hard. The computer plays 24 of the 26 games.
- **Two to four players** in Ludo, Uno-style, Go Fish, Snakes and Ladders, Yahtzee, Scrabble-style and Memory.
- **Drag and drop** or tap: cards, tiles and pieces can be dragged with a mouse or a finger, and everything also works by tapping.
- **Undo and redo**, and every game picks up where you left it, even after closing the browser.
- **Your names on the scoreboard:** write them on the homepage or click a name in a game.
- **Fits any screen**, from a phone to a wide monitor. On a computer the whole game fits on one screen.
- **Pencil & Paper look:** squared, lined, dotted or plain paper, two pen colours, boards taped onto the page, scores in tally marks.
- **Accessible:** keyboard play, screen-reader labels, and players' pieces differ in shape or pattern as well as colour.
- **Works offline** and can be installed as an app. Sounds are made in the browser, so no audio files are downloaded.
- **Private:** no accounts and no server; everything is saved in your own browser.

## Run it yourself

You need [Node.js](https://nodejs.org/) 20.19 or newer (22 recommended).

```bash
npm install
npm run dev         # open http://localhost:5173/
```

| Command | What it does |
|---|---|
| `npm test` | Runs the tests (rules tests for every game, plus a complete play-through of each) |
| `npm run lint` | Checks the code with Biome (`npm run format` fixes formatting) |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Builds the site into `dist/` |

Built with React 19, TypeScript, Vite, Tailwind CSS 4, Vitest and Biome.

## How the code is laid out

```
index.html                 the homepage (src/home)
allgames/<id>/index.html   one page per game
src/games/registry.ts      every game: id, title, category and rules text
src/games/<id>/engine.ts   the rules, as pure functions with no React and no page code
src/games/<id>/ai.ts       the computer player
src/games/<id>/<Game>.tsx  the game page
src/shared/                the game shell, scoreboard, cards, drag and drop, saving, sounds
src/styles/notebook.css    the whole look, in one file
```

Each game's rules live in its `engine.ts` and are tested on their own, so the page code only draws the
board and passes moves in. The build creates a page for every game in the registry.

### Adding a game

1. Add the game to `src/games/registry.ts`.
2. Write `src/games/<id>/engine.ts` (it implements `GameEngine` from `src/shared/engine.ts`) and its `engine.test.ts`.
3. Run `scripts/scaffold-entry.sh <id> <ComponentName> "<Title>"` to create the page entry, then build the page with `useMatch` and the shared components.
4. Add the game to `src/games/harness.ts`; `npm test` fails until every game has a play-through there.
5. Add its doodle to `src/home/glyphs.ts` and its one-line description to `src/home/blurbs.ts`.

## Deploying

Pushing to `main` runs the GitHub Actions workflow in `.github/workflows/deploy.yml`. It lints, type-checks, tests and builds the site, then publishes it to GitHub Pages.
To set this up in a new copy of the repository, go to **Settings → Pages → Source** and choose **GitHub Actions**.
The site address defaults to `https://muhit-1.github.io/TurnTable/`; set the `SITE_URL` environment variable to change it.

## What's next

Online play is planned: rooms joined with a short code, with no accounts. See [`PLAN.md`](PLAN.md) for the roadmap.

## Contributor

TurnTable is made by **[Muhit-1](https://github.com/Muhit-1)**.

## Licence

The code is under the ISC licence (see [`LICENSE`](LICENSE)). The bundled Shantell Sans font is under the SIL Open Font License 1.1.
