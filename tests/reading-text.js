// Renders written readings for sample people and checks for template holes. Usage: node tests/reading-text.js [print]
global.window = global.self = global;
require('../app/meanings.js'); require('../app/readings.js'); require('../app/compose.js');
const E = require('../app/engine.js');
let bad = 0, n = 0;
for (let i = 0; i < 300; i++) {
  const d = new Date(Date.UTC(1940, 0, 1) + Math.random() * 80 * 365.25 * 864e5);
  const time = i % 5 ? `${String(i % 24).padStart(2, '0')}:${String(i * 7 % 60).padStart(2, '0')}` : null;
  const R = E.compute({ first: 'A', last: 'B', date: d.toISOString().slice(0, 10), time, place: { name: 'x', label: 'x', lat: 40.7, lon: -74, tz: 'America/New_York' } });
  const txt = Compose.plainText('A B', Compose.reading(R, R.profection)); n++;
  const m = txt.match(/.{0,50}(undefined|NaN|\[object|null|  ).{0,30}/g);
  if (m) { bad++; if (bad < 5) console.log(m); }
  if (i === 1 && process.argv[2]) console.log(txt);
}
console.log(`${n} readings, ${bad} with holes`); process.exit(bad ? 1 : 0);
