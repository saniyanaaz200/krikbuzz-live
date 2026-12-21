const base = 'https://krikbuzz-live-n8b5.onrender.com';
const post = (path, body, token) => fetch(base + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify(body),
});
const { token } = await (await post('/api/auth/login', { email: 'fan@test.com', password: 'password123' })).json();
const results = await Promise.all([1, 2, 3, 4, 5, 6].map(n =>
  post('/api/matches/demo/chat', { text: `Great shot ${n}` }, token)));
console.log(results.map(r => r.status));