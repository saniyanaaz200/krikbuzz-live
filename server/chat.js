import { Router } from 'express';
import { q } from './db.js';
import { auth } from './auth.js';
import { publish } from './hub.js';
import { isAbusive } from './ai.js';

const hits = new Map();
function allowed(userId, now = Date.now()) {
  const recent = (hits.get(userId) ?? []).filter(t => now - t < 10000);
  if (recent.length >= 5) return false;
  hits.set(userId, [...recent, now]);
  return true;
}

export const chatRoutes = Router();
chatRoutes.get('/:id/chat', async (req, res) => {
  const messages = await q(`select * from (
      select c.id, u.name, c.body as text, c.created_at
      from chat c join users u on u.id = c.user_id
      where c.match_id = $1 order by c.id desc limit 30) t order by id`, [req.params.id]);
  res.json({ messages });
});

chatRoutes.post('/:id/chat', auth, async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'not found' });
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 300) return res.status(400).json({ error: 'text must be 1-300 characters' });
  if (!allowed(req.user.id)) return res.status(429).json({ error: 'slow down' });
  if (await isAbusive(text)) return res.status(422).json({ error: 'message blocked' });
  const [saved] = await q(`insert into chat (match_id, user_id, body) values ('demo', $1, $2)
    returning id, body as text, created_at`, [req.user.id, text]);
  const [{ name }] = await q('select name from users where id=$1', [req.user.id]);
  publish('demo', { type: 'chat', name, ...saved });
  res.status(201).json({ ...saved, name });
});