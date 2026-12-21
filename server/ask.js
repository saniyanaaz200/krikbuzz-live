import { Router } from 'express';
import { q } from './db.js';
import { auth } from './auth.js';
import { llm } from './ai.js';

const INTENTS = ['top_scorer', 'top_bowler', 'score', 'run_rate', 'player_runs', 'unknown'];
const REFUSE = "I can't answer that from this match's data.";

async function intentOf(question) {
  try {
    const reply = await llm(`Classify a question about the cricket match being played now. Reply with only one of: ${INTENTS.join(', ')}. Use unknown for predictions, other matches, history or anything else.`, question);
    return INTENTS.find(i => reply.trim() === i) ?? 'unknown';
  } catch {
    if (/will|last|previous/i.test(question)) return 'unknown';
    if (/top scorer|most runs/i.test(question)) return 'top_scorer';
    if (/most wickets|top bowler/i.test(question)) return 'top_bowler';
    if (/run rate/i.test(question)) return 'run_rate';
    return /^(what is |what's )?the score\??$/i.test(question) ? 'score' : 'unknown';
  }
}

async function answer(question) {
  const intent = await intentOf(question);
  if (intent === 'unknown') return REFUSE;
  const balls = await q(`select * from balls where match_id='demo'
    and cycle = (select max(cycle) from balls where match_id='demo') order by seq`);
  if (!balls.length) return 'The match has not started yet.';
  const total = (list, key, value) => {
    const sums = {};
    for (const b of list) sums[b[key]] = (sums[b[key]] ?? 0) + value(b);
    return Object.entries(sums).sort((a, b) => b[1] - a[1]);
  };
  const leaders = list => list.filter(x => x[1] === list[0][1]).map(x => x[0]).join(' and ');
  const batters = total(balls, 'striker', b => b.runs_bat);
  if (intent === 'top_scorer') return `Top scorer: ${leaders(batters)}, ${batters[0][1]} runs.`;
  if (intent === 'top_bowler') {
    const bowlers = total(balls, 'bowler', b => (b.wicket ? 1 : 0));
    return bowlers[0][1] ? `Most wickets: ${leaders(bowlers)}, ${bowlers[0][1]}.` : 'No wickets yet.';
  }
  if (intent === 'player_runs') {
    const found = batters.find(([name]) => question.toLowerCase().includes(name.toLowerCase()));
    return found ? `${found[0]} has ${found[1]} runs.` : REFUSE;
  }
  const innings = balls.at(-1).innings;
  const now = balls.filter(b => b.innings === innings);
  const runs = now.reduce((s, b) => s + b.runs_bat + b.extras, 0);
  const legal = now.filter(b => b.legal).length;
  if (intent === 'run_rate') return `Run rate: ${legal ? (runs * 6 / legal).toFixed(2) : '0.00'} (innings ${innings}).`;
  return `Innings ${innings}: ${runs}/${now.filter(b => b.wicket).length} in ${Math.floor(legal / 6)}.${legal % 6} overs.`;
}

export const askRoutes = Router();
askRoutes.post('/:id/ask', auth, async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'not found' });
  const question = req.body?.question;
  if (typeof question !== 'string' || !question.trim() || question.length > 200)
    return res.status(400).json({ error: 'question must be 1-200 characters' });
  res.json({ answer: await answer(question.trim()) });
});