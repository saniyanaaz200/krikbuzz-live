# Architecture

## Overview

One Node service (Express + `ws`) on Render serves the REST API, the WebSocket hub and the built React app. Data lives in Postgres (Supabase). Commentary, moderation and question classification use an LLM (Gemini) through one function, `llm()` in `server/ai.js`.

```mermaid
flowchart LR
  Fan[React web app] -->|REST| API[Express API]
  Fan <-->|WebSocket /ws| Hub[WebSocket hub]
  Sim[Simulator timer] --> Ingest[Ball ingest queue]
  API --> Ingest
  Ingest --> DB[(Postgres)]
  Ingest --> Hub
  API --> LLM[LLM]
```

## Data model

- `users`: email, password hash (bcrypt), `role` (`fan` or `admin`). Role is never read from a request. The admin is created at startup from environment variables.
- `matches`: one row per match, with `last_seq`, the latest sequence number.
- `balls`: one row per delivery, keyed by `(match_id, seq)`. Also holds `cycle`, innings, over, ball number, striker, bowler, runs, extras, wide/no-ball type, `legal`, `wicket` and the commentary line.
- `predictions`: unique on `(match_id, cycle, innings, over_no, user_id)`. The database itself stops a second prediction for the same over.
- `chat`, `commentary_cache`, `summaries`.

## The live match

The demo innings is a fixed script built once from a seeded random generator (`server/simulator.js`). A timer calls `nextBall()` every 2.5 seconds. The script position comes from `last_seq`, so a restart continues where it stopped and the match loops forever. `seq` keeps increasing across loops, and `cycle` tells the loops apart. Only the last 20 loops of balls are kept so the free database does not fill up.

All ball writes and prediction writes run through one in-process queue (`inQueue`). That gives two guarantees: sequence numbers are gapless and in order, and a prediction can never be saved for an over that started between the check and the write.

The scoreboard is computed from the balls in SQL. Runs include extras. Overs count legal balls only, so wides and no-balls do not advance the over. Run rate is runs times 6 divided by legal balls.

## Realtime and replay

1. After a ball is saved, `publish()` sends it to every socket in that match's room. The JSON is built once, not once per fan.
2. A connecting client may pass `since=<seq>`. The server adds the client to the room first and holds live messages in a buffer. It then reads every ball after `since` from Postgres and sends them in order. Last it empties the buffer.
3. Each client remembers the last `seq` it was sent and ignores anything not higher, so the overlap between replay and live messages never causes a duplicate or a gap.

The web app reconnects with growing delays (1, 2, 4 up to 10 seconds) and passes its last `seq`.

## Predictions

Only the next over that has not started is open. The server works it out from the latest ball, so a client cannot choose a later over or one already bowled. When the last legal ball of an over is saved, `scoreOver()` scores every unscored prediction for that over: 10 points for the right bucket, 3 for the neighbouring bucket, 0 otherwise. It only touches rows where `points is null`, so nothing is scored twice.

## AI and how it is kept honest

- **Commentary:** the model sees only the ball's own fields. Because the demo repeats, one line is generated per scripted ball in batches, stored in `commentary_cache` and reused. This keeps requests within free limits. It runs in the background, and until a line exists a template line is used, so the live feed never waits for the model.
- **Ask the match:** the model only classifies the question into a fixed list of intents. The numbers come from SQL on stored balls, and code builds the sentence. Unknown intents, parse errors and unavailable models give a refusal. The model never writes a number.
- **Moderation:** a word list, then a model check. If the model is unavailable only the word list applies, and abusive messages that are not on the list could pass.
- **Innings summary:** three highlights are computed with SQL, the model rewrites them, and the rewrite is rejected if it contains a number that is not in the data.

## Security

Passwords are hashed with bcrypt. Tokens are JWTs signed with a server secret. Roles are checked on the server. Chat is limited to 5 messages per 10 seconds per user, held in memory. Input length is limited. The browser prints chat text as text, not HTML.

## What would break first at 100,000 fans

The single Node process: memory for the sockets and the CPU and bandwidth to send every ball to every socket. After that, a mass reconnect after a network blip would send many replay queries to the database at the same time.

Planned fixes, none built or load tested:

- Several WebSocket instances behind a load balancer, with Redis pub/sub carrying each ball to all of them.
- Recent balls cached in memory, so a reconnect does not need the database.
- Random delay before reconnecting, so fans do not all return at once.
- Closing sockets that cannot keep up.
- Moving the rate limit and prediction lock out of process memory.

## Known limits

- One instance only. Redis fan-out (G1) was not built.
- The demo match is scripted, not real data.
- The chat rate limit is lost on restart.
- Ask handles a short list of question types.
- No push notifications and no offline mode.
