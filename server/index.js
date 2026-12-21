import 'dotenv/config';
import http from 'node:http';
import { app } from './app.js';
import { ensureAdmin } from './auth.js';
import { nextBall } from './match.js';
import { attach } from './hub.js';

await ensureAdmin();

const server = http.createServer(app);
attach(server);
server.listen(process.env.PORT || 3000, () => console.log('running'));

if (process.env.RUN_SIMULATOR !== 'false') {
  setInterval(() => nextBall().catch(console.error), 2500);
}