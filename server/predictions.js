import { Router } from 'express';
import { q } from './db.js';
import { auth } from './auth.js';
import { inQueue } from './match.js';
import { BUCKETS } from './points.js';
import { SCRIPT } from './simulator.js';

// the next over that has not started yet
async function openOver() {
  const [{ last_seq }] = await q("select last_seq from matches where id='demo'");
  if (!last_seq) return { cycle: 1, innings: 1, over: 1 };
  const cycle = Math.floor((last_seq - 1) / SCRIPT.length) + 1;
  const last = SCRIPT[(last_seq - 1) % SCRIPT.length];
  const ended = SCRIPT[last_seq % SCRIPT.length].innings !== last.innings;
  if (!ended && last.over_no < 20) return { cycle, innings: last.innings, over: last.over_no + 1 };
  return last.innings === 1 ? { cycle, innings: 2, over: 1 } : { cycle: cycle + 1, innings: 1, over: 1 };
}

export const predictionRoutes = Router();
predictionRoutes.param('id', (req, res, next, id) =>
  id === 'demo' ? next() : res.status(404).json({ error: 'not found' }));

predictionRoutes.get('/:id/predictions/open', async (req, res) => res.json(await openOver()));

predictionRoutes.post('/:id/predictions', auth, async (req, res) => {
  const { innings, over, bucket } = req.body ?? {};
  if (!Number.isInteger(innings) || !Number.isInteger(over) || !BUCKETS.includes(bucket))
    return res.status(400).json({ error: 'innings, over and bucket (0-5, 6-10, 11+) required' });
  // queued, so a ball cannot arrive between the check and the save
  const [status, body] = await inQueue(async () => {
    const open = await openOver();
    if (innings !== open.innings || over !== open.over)
      return [409, { error: 'that over is not open', open }];
    const [saved] = await q(
      `insert into predictions (match_id, cycle, innings, over_no, user_id, bucket)
       values ('demo', $1, $2, $3, $4, $5) on conflict do nothing returning id`,
      [open.cycle, innings, over, req.user.id, bucket]);
    return saved ? [201, { innings, over, bucket }] : [409, { error: 'already predicted' }];
  });
  res.status(status).json(body);
});

predictionRoutes.get('/:id/leaderboard', async (req, res) => {
  const leaderboard = await q(
    `select u.id as "userId", u.name, sum(p.points)::int as points
     from predictions p join users u on u.id = p.user_id
     where p.match_id='demo' and p.points is not null
     group by u.id, u.name order by points desc, u.name limit 50`);
  res.json({ leaderboard });
});