import { Router } from 'express';
import { q } from './db.js';
import { publish } from './hub.js';
import { auth, admin } from './auth.js';
import { SCRIPT } from './simulator.js';
import { scoreOver } from './points.js';
import { commentaryFor } from './ai.js';
import { summarise } from './summary.js';

let queue = Promise.resolve();
export const inQueue = job => {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
};

export const nextBall = () => inQueue(async () => {
  const [{ last_seq }] = await q("select last_seq from matches where id='demo'");
  const ball = { match_id: 'demo', seq: last_seq + 1,
    cycle: Math.floor(last_seq / SCRIPT.length) + 1, ...SCRIPT[last_seq % SCRIPT.length] };
  ball.commentary = commentaryFor(last_seq % SCRIPT.length) ?? ball.commentary; 
  const cols = Object.keys(ball);
  // one statement, so both changes happen or neither does
  await q(`with saved as (insert into balls (${cols}) values (${cols.map((_, i) => '$' + (i + 1))}))
           update matches set last_seq = ${ball.seq} where id = 'demo'`, Object.values(ball));
  publish('demo', { type: 'ball', ...ball, score: await score('demo') });
  const next = SCRIPT[ball.seq % SCRIPT.length];
  if (next.over_no !== ball.over_no || next.innings !== ball.innings) await scoreOver(ball);
  if (next.innings !== ball.innings) summarise(ball).catch(console.error);
  if (last_seq % SCRIPT.length === 0)   // new cycle: keep only the last 20
    await q("delete from balls where match_id='demo' and seq <= $1", [ball.seq - 20 * SCRIPT.length]);
  return ball;
});

async function score(matchId) {
  const [s] = await q(
    `with latest as (select cycle, innings from balls where match_id=$1 order by seq desc limit 1)
     select cycle, innings, sum(runs_bat + extras)::int as runs,
       count(*) filter (where wicket)::int as wickets,
       count(*) filter (where legal)::int as legal
     from balls join latest using (cycle, innings) where match_id=$1 group by cycle, innings`, [matchId]);
  if (!s) return null;
  return { ...s, overs: `${Math.floor(s.legal / 6)}.${s.legal % 6}`,
    runRate: s.legal ? Number((s.runs * 6 / s.legal).toFixed(2)) : 0 };
}

export const matchRoutes = Router();

matchRoutes.get('/', async (req, res) => {
  const matches = await q('select id, title from matches');
  for (const m of matches) m.score = await score(m.id);
  res.json({ matches });
});

matchRoutes.get('/:id/balls', async (req, res) => {
  const last = Math.min(Number(req.query.last) || 0, 100);
  const balls = last
    ? await q(`select * from (select * from balls where match_id=$1 order by seq desc limit $2) t order by seq`,
        [req.params.id, last])
    : await q('select * from balls where match_id=$1 and seq>$2 order by seq',
        [req.params.id, Number(req.query.since) || 0]);
  res.json({ balls: balls.map(b => ({ type: 'ball', ...b })) });
});

matchRoutes.post('/:id/simulate', auth, admin, async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'not found' });
  res.json({ ball: await nextBall() });
});