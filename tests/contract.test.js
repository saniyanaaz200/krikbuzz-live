// Runs against a running server: set LIVE_URL first
import { describe, it, expect, beforeAll } from 'vitest';
import WebSocket from 'ws';

const BASE = process.env.LIVE_URL;
const match = '/api/matches/demo';

async function call(path, body, token) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
const newFan = async () => {
  const user = { email: `test${Date.now()}${Math.random()}@test.com`, password: 'password123', name: 'Tester' };
  const res = await call('/api/auth/signup', user);
  return { user, ...res };
};

describe.skipIf(!BASE)('API contract', { timeout: 60000 }, () => {
  let fan;
  beforeAll(async () => { fan = await newFan(); }, 90000);
  const token = () => fan.data.token;

  it('health', async () => {
    expect((await call('/api/health')).data).toEqual({ status: 'ok' });
  });
  it('signup, duplicate and wrong password', async () => {
    expect(fan.status).toBe(201);
    expect(fan.data.user.role).toBe('fan');
    expect((await call('/api/auth/signup', fan.user)).status).toBe(409);
    expect((await call('/api/auth/login', { ...fan.user, password: 'wrongpass1' })).status).toBe(401);
    expect((await call('/api/auth/login', fan.user)).status).toBe(200);
  });
  it('matches and balls after a sequence number', async () => {
    expect((await call('/api/matches')).data.matches[0].id).toBe('demo');
    const { balls } = (await call(`${match}/balls?since=0`)).data;
    const since = balls.at(-5).seq;
    const later = (await call(`${match}/balls?since=${since}`)).data.balls;
    expect(later[0].seq).toBe(since + 1);
  });
  it('websocket sends numbered balls', async () => {
    const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?matchId=demo`);
    const ball = await new Promise((resolve, reject) => {
      ws.on('error', reject);
      ws.on('message', d => { const m = JSON.parse(d); if (m.type === 'ball') resolve(m); });
    });
    ws.close();
    expect(Number.isInteger(ball.seq)).toBe(true);
  });
  it('predictions need login, a valid bucket, and only one per over', async () => {
    const { data: open } = await call(`${match}/predictions/open`);
    const pick = { innings: open.innings, over: open.over, bucket: '6-10' };
    expect((await call(`${match}/predictions`, pick)).status).toBe(401);
    expect((await call(`${match}/predictions`, { ...pick, bucket: '7' }, token())).status).toBe(400);
    await call(`${match}/predictions`, pick, token());
    expect((await call(`${match}/predictions`, pick, token())).status).toBe(409);
    expect((await call(`${match}/leaderboard`)).status).toBe(200);
  });
  it('chat blocks abuse', async () => {
    expect((await call(`${match}/chat`, { text: 'you idiot' }, token())).status).toBe(422);
  });
  it('chat rate limit', async () => {
    const other = (await newFan()).data.token;
    const results = await Promise.all([1, 2, 3, 4, 5, 6].map(n =>
      call(`${match}/chat`, { text: `Great shot ${n}` }, other)));
    expect(results.filter(r => r.status === 429)).toHaveLength(1);
  });
  it('ask refuses what the data cannot answer', async () => {
    const res = await call(`${match}/ask`, { question: 'Who will win the next World Cup?' }, token());
    expect(res.data.answer).toContain("can't answer");
  });
  it('simulate is admin only', async () => {
    expect((await call(`${match}/simulate`, {}, token())).status).toBe(403);
  });
});
