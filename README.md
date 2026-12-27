# Everything Is Green

A browser-based narrative strategy game about delivering something useful inside a company that keeps changing what success means.

**Status:** Playable six-week quarter. Four endings, a consequence screen, and a review slide.

## Prototype question

Does the player recognise the situation, care about the choice, understand the consequence and want to try another approach?

## Run locally

```bash
npm install
npm run dev
```

## Test and build

```bash
npm ci               # clean install
npm run typecheck    # tsc --noEmit, including tests and scripts
npm test             # Vitest + happy-dom
npm run build        # typecheck, then production build into dist/
npm run check:endings  # replay the five authored ending paths
npm run check        # all of the above
```

Tests live in `tests/`: engine rules, authored content, the screens in happy-dom, and the source page plus production build output.

GitHub Actions runs the same checks on pushes to `main` and on pull requests (`.github/workflows/ci.yml`).

## Structure

- `src/types.ts` — GameState, Event, Choice, Effect, Condition
- `src/events.ts` — Authored events and endings
- `src/engine.ts` — Eligibility, effects, history, week advance
- `src/main.ts` — Week loop, consequence screen, review slide
- `scripts/ending-paths.ts` — Replays the authored ending paths against the engine
- `tests/` — Automated tests

Events are data. Adding or changing one should be a small, reviewable change.

## First slice

Six weeks: a late dependency, the original date, Status Monday or a quiet fix that surfaces, a restructure, time for one of three unless you take the evening, and a review that follows the restructure. Four endings. After each choice the player sees the cost before the next week or the slide.
