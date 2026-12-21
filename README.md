# Krikbuzz Live

A real-time cricket match centre with AI commentary and questions.

Live: https://krikbuzz-live-n8b5.onrender.com

## Architecture

```mermaid
flowchart LR
  W[React web app] -->|REST| A[Express API]
  A <-->|WebSocket /ws| W
  S[Ball simulator] --> A
  A --> D[(Postgres on Supabase)]
  A --> L[Gemini LLM]
```

One Node service on Render serves the API, the WebSocket hub and the built web app.

## Run locally

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in.
3. Run `server/schema.sql` on your Postgres database.
4. `npm run dev`, and in a second terminal `npm --prefix web run dev`.

If two servers share a database, set `RUN_SIMULATOR=false` on all but one.

## API

| Endpoint | Auth |
| --- | --- |
| GET /api/health | none |
| POST /api/auth/signup, /api/auth/login | none |
| GET /api/matches, /api/matches/demo/balls?since=N | none |
| GET /api/matches/demo/predictions/open, /leaderboard | none |
| POST /api/matches/demo/predictions, /chat, /ask | fan |
| POST /api/matches/demo/simulate | admin |
| WS /ws?matchId=demo&since=N | none |

## Design decisions

- **Replay:** a new socket is buffered while missed balls are read from the database, then the buffer is sent, skipping duplicates.
- **AI commentary:** generated from ball data, once per scripted ball, and cached. A template line is used until it exists, so the feed never waits.
- **Ask the match:** the AI only classifies the question. Numbers come from the database and code writes the answer. Anything else is refused.
- **Moderation:** a word list, then the AI. If the AI is unavailable, only the word list applies.

## Assumptions

- Over numbers in the API start at 1. Only the next over that has not started is open.
- "3 for the next one" means the neighbouring bucket.
- The demo loops forever. Sequence numbers keep increasing, and only the last 20 matches of balls are kept.
- Top scorer and top bowler cover both innings of the current match.

## Tests

- `npm test` runs the unit tests.
- With `LIVE_URL` set to a running server, it also runs the contract tests. They create test users and chat messages.
- `node tests/load.js "wss://HOST/ws?matchId=demo"` connects 50 clients. In a run on the live link, the balls shown reached all 50 within 634 ms of the first.

## Limits and scaling

The app runs as one instance. The chat rate limit and the prediction lock are held in memory. At very large audiences, sockets, broadcast CPU and bandwidth on that process would break first. The planned fix is several instances with Redis pub/sub, which is not built yet.
## Bonus: voice Ask
On the Ask tab, tap the microphone and speak a question. It needs a browser with speech recognition, such as Chrome. The button is hidden elsewhere.

## Innings summary
When an innings ends, 3 highlights are computed from stored balls and worded by the AI. Lines with numbers not in the data are rejected, and the plain facts are shown instead.