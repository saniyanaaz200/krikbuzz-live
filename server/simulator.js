const TEAMS = [
  ['Arjun','Rohan','Vikram','Sameer','Kiran','Nikhil','Imran','Farhan','Ravi','Ajay','Manoj'],
  ['Rahul','Dev','Aditya','Yash','Karan','Ishaan','Zaid','Harsh','Varun','Suresh','Deepak'],
];

function build() {
  let seed = 2026, target = null;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const balls = [];
  for (const innings of [1, 2]) {
    const bat = TEAMS[innings - 1], bowl = TEAMS[2 - innings];
    let runs = 0, wickets = 0, striker = 0, other = 1, next = 2;
    const alive = () => wickets < 10 && (target === null || runs < target);
    for (let over = 1; over <= 20 && alive(); over++) {
      let legal = 0;
      while (legal < 6 && alive()) {
        const x = random();
        const b = { innings, over_no: over, ball_no: legal + 1,
          striker: bat[striker], bowler: bowl[10 - ((over - 1) % 5)],
          runs_bat: 0, extras: 0, extra_type: null, legal: true, wicket: false };
        if (x < 0.04) { b.extras = 1; b.extra_type = x < 0.03 ? 'wide' : 'noball'; b.legal = false; }
        else if (x < 0.09) b.wicket = true;
        else b.runs_bat = x < 0.40 ? 0 : x < 0.70 ? 1 : x < 0.79 ? 2 : x < 0.80 ? 3 : x < 0.92 ? 4 : 6;
        b.commentary = b.wicket ? `OUT! ${b.bowler} gets ${b.striker}`
          : b.extra_type ? `${b.extra_type} from ${b.bowler}`
          : `${b.bowler} to ${b.striker}, ${b.runs_bat} run(s)`;
        balls.push(b);
        runs += b.runs_bat + b.extras;
        if (b.legal) legal++;
        if (b.wicket) { wickets++; if (wickets < 10) striker = next++; }
        if (b.runs_bat % 2) [striker, other] = [other, striker];
      }
      [striker, other] = [other, striker];
    }
    target = runs + 1;
  }
  return balls;
}
export const SCRIPT = build();