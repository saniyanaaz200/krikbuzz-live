const base = 'https://krikbuzz-live-n8b5.onrender.com';
const call = async (path, body, token) => {
  const r = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  return [r.status, await r.json()];
};
const [, { token }] = await call('/api/auth/login', { email: 'fan@test.com', password: 'password123' });
const [, open] = await call('/api/matches/demo/predictions/open');
const pick = { innings: open.innings, over: open.over, bucket: '6-10' };
console.log('first', await call('/api/matches/demo/predictions', pick, token));
console.log('again', await call('/api/matches/demo/predictions', pick, token));
console.log('waiting 40 seconds...');
await new Promise(done => setTimeout(done, 40000));
console.log(await call('/api/matches/demo/leaderboard'));