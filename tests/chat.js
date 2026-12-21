const base = 'https://krikbuzz-live-n8b5.onrender.com';
const post = (path, body, token) => fetch(base + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify(body),
});
const { token } = await (await post('/api/auth/login', { email: 'fan@test.com', password: 'password123' })).json();
for (const text of ['you idiot', 'you are worthless garbage', 'Great shot', 'What a match', 'Come on', 'One more'])
  console.log((await post('/api/matches/demo/chat', { text }, token)).status, text);