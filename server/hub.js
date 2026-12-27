import Redis from 'ioredis';
import { WebSocketServer } from 'ws';
import { q } from './db.js';

const rooms = new Map();
const room = id => {
  if (!rooms.has(id)) rooms.set(id, new Set());
  return rooms.get(id);
};

function send(client, msg, text) {
  if (msg.type === 'ball') {
    if (msg.seq <= client.lastSeq) return; // no duplicates
    client.lastSeq = msg.seq;
  }
  if (client.ws.readyState === 1) client.ws.send(text ?? JSON.stringify(msg));
}

const CHANNEL = 'krikbuzz';
const redisUrl = process.env.REDIS_URL;
const pub = redisUrl ? new Redis(redisUrl) : null;

// send to the fans connected to THIS instance
function deliver(matchId, msg) {
  const text = JSON.stringify(msg); // convert once for everyone
  for (const c of room(matchId)) c.buffer ? c.buffer.push(msg) : send(c, msg, text);
}

if (redisUrl) {
  const sub = new Redis(redisUrl);
  pub.on('error', err => console.error('redis pub:', err.message));
  sub.on('error', err => console.error('redis sub:', err.message));
  sub.subscribe(CHANNEL);
  sub.on('message', (_, text) => {
    const { matchId, msg } = JSON.parse(text);
    deliver(matchId, msg);
  });
}

export function publish(matchId, msg) {
  if (pub?.status === 'ready') pub.publish(CHANNEL, JSON.stringify({ matchId, msg }));
  else deliver(matchId, msg); // no Redis, or it is down: fans on this instance still get it
}

export function attach(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    const params = new URL(req.url, 'http://x').searchParams;
    const matchId = params.get('matchId') || 'demo';
    const since = params.has('since') ? Number(params.get('since')) || 0 : null;
    const client = { ws, buffer: [], lastSeq: since ?? 0 };
    room(matchId).add(client); // live balls wait in the buffer
    ws.on('close', () => room(matchId).delete(client));
    ws.on('error', () => ws.terminate());
    try {
      if (since !== null) {
        const old = await q('select * from balls where match_id=$1 and seq>$2 order by seq',
          [matchId, since]);
        for (const b of old) send(client, { type: 'ball', ...b });
      }
      for (const m of client.buffer) send(client, m);
      client.buffer = null;
    } catch { ws.close(1011); }
  });
}