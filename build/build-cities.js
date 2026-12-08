const cities = require('all-the-cities'), tzlookup = require('tz-lookup'), fs = require('fs');
const out = process.argv[2]; const zones = [], zi = {}, buckets = {};
const key = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
let n = 0;
for (const c of cities) {
  if (c.population < 5000 && !/PPLC|PPLA$/.test(c.featureCode)) continue;
  const [lon, lat] = c.loc.coordinates; let tz;
  try { tz = tzlookup(lat, lon); } catch { continue; }
  if (!(tz in zi)) { zi[tz] = zones.length; zones.push(tz); }
  const k = key(c.name)[0] || '_'; const b = /[a-z]/.test(k) ? k : '_';
  (buckets[b] ||= []).push([c.name, c.country, ['US','CA','AU'].includes(c.country) ? c.adminCode : '', +lat.toFixed(3), +lon.toFixed(3), zi[tz], c.population]);
  n++;
}
fs.writeFileSync(`${out}/zones.json`, JSON.stringify(zones));
let total = 0;
for (const [b, rows] of Object.entries(buckets)) { rows.sort((x, y) => y[6] - x[6]); const s = JSON.stringify(rows); total += s.length; fs.writeFileSync(`${out}/${b}.json`, s); }
console.log(n, 'cities', zones.length, 'zones', (total / 1e6).toFixed(2), 'MB total', Object.keys(buckets).length, 'files');
