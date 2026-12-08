// Run: NODE_PATH=<dir with astronomy-engine> node tests/reference-charts.js
const assert = require('assert'); const E = require('../app/engine.js');
const now = new Date('2026-12-08T12:00:00Z');
// Gate wheel sanity: known incarnation-cross pairs sit opposite each other.
for (const [a, b] of [[1,2],[13,7],[51,57],[61,62],[32,42],[36,6],[24,44],[37,40],[30,29],[63,64],[5,35],[11,12],[19,33],[9,16],[14,8],[25,46]]) {
  const lonA = [...Array(3600)].map((_, i) => i / 10).find(l => E.gateLine(l).gate === a);
  assert.strictEqual(E.gateLine(lonA + 180 + 0.01).gate, b, `gate ${a} should oppose ${b}`);
}
// Ra Uru Hu, 9 Apr 1948 00:14, Montreal: Manifestor, Splenic, 5/1, Left Angle Cross of the Clarion (51/57 | 61/62).
const ra = E.compute({ date: '1948-04-09', time: '00:14', place: { lat: 45.5088, lon: -73.5878, tz: 'America/Toronto' } }, now);
assert.deepStrictEqual([ra.hd.type, ra.hd.authority, ra.hd.profile, ra.hd.cross.gates.join(',')], ['Manifestor', 'Splenic', '5/1', '51,57,61,62']);
// Barack Obama, 4 Aug 1961 19:24, Honolulu (Astro-Databank, rated AA): Asc 18°03' Aquarius, Sun 12°33' Leo, Moon 3°21' Gemini.
const ob = E.compute({ date: '1961-08-04', time: '19:24', place: { lat: 21.3069, lon: -157.8583, tz: 'Pacific/Honolulu' } }, now);
assert.strictEqual(ob.chart.angles.asc.text, '18°03′ Aquarius');
assert.strictEqual(ob.chart.bodies[0].text, '12°33′ Leo');
assert.strictEqual(ob.chart.bodies[1].text, '3°21′ Gemini');
assert.deepStrictEqual([ob.profection.age, ob.profection.house, ob.profection.sign, ob.profection.timeLord], [65, 6, 'Cancer', 'Moon']);
console.log('All reference checks passed.');
