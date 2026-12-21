import 'dotenv/config';
import { ensureAdmin } from './auth.js';
import http from 'node:http';
import { app } from './app.js';
await ensureAdmin();
const server = http.createServer(app);
server.listen(process.env.PORT || 3000, () => console.log('running'));