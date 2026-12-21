import WebSocket from 'ws';
const url = process.argv[2];
const seen = new Map();
for (let i = 0; i < 50; i++) {
  new WebSocket(url)
    .on('error', e => console.log(e.message))
    .on('message', data => {
      const m = JSON.parse(data);
      if (m.type !== 'ball') return;
      const s = seen.get(m.seq) ?? { first: Date.now(), count: 0 };
      s.count++;
      seen.set(m.seq, s);
      if (s.count === 50) console.log('ball', m.seq, 'reached all 50 in', Date.now() - s.first, 'ms');
    });
}