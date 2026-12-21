import { Router } from 'express';
import { q } from './db.js';
import { llm } from './ai.js';
import { publish } from './hub.js';

const best = (balls, key, value) => {
  const sums = {};
  for (const b of balls) sums[b[key]] = (sums[b[key]] ?? 0) + value(b);
  return Object.entries(sums).sort((a, b) => b[1] - a[1])[0];
};

export async function summarise({ match_id, cycle, innings }) {
  const balls = await q('select * from balls where match_id=$1 and cycle=$2 and innings=$3',
    [match_id, cycle, innings]);
  if (!balls.length) return;
  const [batter, runs] = best(balls, 'striker', b => b.runs_bat);
  const [bowler, wickets] = best(balls, 'bowler', b => (b.wicket ? 1 : 0));
  const [over, overRuns] = best(balls, 'over_no', b => b.runs_bat + b.extras);
  let highlights = [
    `${batter} top scored with ${runs} runs.`,
    `${bowler} took the most wickets: ${wickets}.`,
    `The biggest over was over ${over}, with ${overRuns} runs.`,
  ];
  try {
    const reply = await llm('Rewrite each cricket fact as one lively sentence. Keep every name and number exactly, in digits, and add no other facts or numbers. Reply with only a JSON array of 3 strings.', JSON.stringify(highlights));
    const out = JSON.parse(reply.match(/\[[\s\S]*\]/)[0]);
    const allowed = new Set(highlights.join(' ').match(/\d+/g));
    const safe = out.length === 3 && out.every(line => typeof line === 'string'
      && (line.match(/\d+/g) ?? []).every(n => allowed.has(n)));
    if (safe) highlights = out;
  } catch (err) { console.error('summary:', err.message); }
  await q('insert into summaries values ($1, $2, $3, $4) on conflict do nothing',
    [match_id, cycle, innings, JSON.stringify(highlights)]);
  publish(match_id, { type: 'summary', cycle, innings, highlights });
}

export const summaryRoutes = Router();
summaryRoutes.get('/:id/summary', async (req, res) => {
  const [summary] = await q(`select cycle, innings, highlights from summaries
    where match_id=$1 order by cycle desc, innings desc limit 1`, [req.params.id]);
  res.json({ summary: summary ?? null });
});