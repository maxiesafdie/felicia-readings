// Group readings for random people: checks for template holes and prints score spread. Usage: node tests/group-text.js [print]
global.window = global.self = global;
require('../app/meanings.js'); require('../app/readings.js'); require('../app/compose.js');
global.Engine = require('../app/engine.js'); require('../app/group.js');
const person = i => { const d = new Date(Date.UTC(1950, 0, 1) + Math.random() * 60 * 365.25 * 864e5); const time = i % 4 ? `${String(i % 24).padStart(2, '0')}:15` : null;
  return { name: 'P' + i, R: Engine.compute({ first: 'P' + i, last: '', date: d.toISOString().slice(0, 10), time, place: { name: 'x', label: 'x', lat: 34, lon: -118, tz: 'America/Los_Angeles' } }) }; };
const hs = [], fs = []; let bad = 0;
for (let i = 0; i < 200; i++) {
  const P = Group.pair(person(i), person(i + 1)); hs.push(P.harmony); fs.push(P.friction);
  const txt = JSON.stringify(P); if (/undefined|NaN|null,"name"/.test(txt)) { bad++; if (bad < 3) console.log(txt.match(/.{80}(undefined|NaN).{40}/)); }
  if (i === 0 && process.argv[2]) console.log(P.summary, '\n', P.elements, '\n', P.aspects.slice(0, 4).map(a => `${a.a}-${a.b} ${a.type} ${a.tone}: ${a.text}`).join('\n'), '\n', P.areas, '\n', JSON.stringify(P.design));
}
const G = Group.group([0, 1, 2, 3].map(person)); if (process.argv[2]) console.log(G.elements, G.types, G.openTogether, G.pairs.length);
const q = a => { a.sort((x, y) => x - y); return [a[10], a[50], a[100], a[150], a[190]]; };
console.log('harmony pct', q(hs), 'friction pct', q(fs), 'bad', bad); process.exit(bad ? 1 : 0);
