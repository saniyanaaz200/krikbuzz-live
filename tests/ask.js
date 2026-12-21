const base = 'https://krikbuzz-live-n8b5.onrender.com';
const post = async (path, body, token) => (await fetch(base + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify(body),
})).json();
const { token } = await post('/api/auth/login', { email: 'fan@test.com', password: 'password123' });
for (const question of ['Who is the top scorer?', 'What is the score?', 'Who will win the next World Cup?'])
  console.log(question, await post('/api/matches/demo/ask', { question }, token));