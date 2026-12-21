import { q } from './db.js';
import { publish } from './hub.js';

export const BUCKETS = ['0-5', '6-10', '11+'];
const indexFor = runs => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);
export const points = (picked, runs) => {
  const gap = Math.abs(BUCKETS.indexOf(picked) - indexFor(runs));
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
};

export async function scoreOver({ match_id, cycle, innings, over_no }) {
  const where = 'match_id=$1 and cycle=$2 and innings=$3 and over_no=$4';
  const key = [match_id, cycle, innings, over_no];
  const [{ runs }] = await q(`select sum(runs_bat + extras)::int as runs from balls where ${where}`, key);
  for (const bucket of BUCKETS)
    await q(`update predictions set points=$5 where ${where} and bucket=$6 and points is null`,
      [...key, points(bucket, runs), bucket]);
  publish(match_id, { type: 'leaderboard' });
}
create table if not exists summaries (
  match_id text, cycle int, innings int, highlights jsonb,
  primary key (match_id, cycle, innings));
alter table summaries enable row level security;