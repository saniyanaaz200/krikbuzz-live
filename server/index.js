import { nextBall } from './match.js';
import { attach } from './hub.js';
import 'dotenv/config';
import { ensureAdmin } from './auth.js';
import http from 'node:http';
import { app } from './app.js';
await ensureAdmin();
if (process.env.RUN_SIMULATOR !== 'false') setInterval(() => nextBall().catch(console.error), 2500);
const server = http.createServer(app);

server.listen(process.env.PORT || 3000, () => console.log('running'));