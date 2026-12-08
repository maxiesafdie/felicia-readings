// Numerology checks. Usage: node tests/numerology.js
global.self = global; require('../app/numerology.js'); const N = Numerology; let bad = 0;
const eq = (label, got, want) => { if (got !== want) { bad++; console.log('FAIL', label, got, '!=', want); } };
eq('LP 1990-05-14 (5+5+1=11 master)', N.compute({ first: 'A', date: '1990-05-14' }).lifePath.value, 11);
eq('LP 1985-09-11 (9+11+5=25=7)', N.compute({ first: 'A', date: '1985-09-11' }).lifePath.value, 7);
eq('LP 1977-12-31 (3+4+6=13=4, karmic 13)', N.compute({ first: 'A', date: '1977-12-31' }).lifePath.karmic, 13);
eq('soul Mary Lynn (Y vowel) = 6', N.compute({ first: 'Mary', last: 'Lynn', date: '2000-01-01' }).soul.value, 6);
eq('soul Kaye Yolanda (Y consonant) = 5', N.compute({ first: 'Kaye', last: 'Yolanda', date: '2000-01-01' }).soul.value, 5);
eq('expression Ana Ray = 6', N.compute({ first: 'Ana', last: 'Ray', date: '2000-01-01' }).expression.value, 6);
eq('personal year 1990-05-14 on 2026-12-08 = 2', N.compute({ first: 'A', date: '1990-05-14' }, new Date(2026, 11, 8)).personalYear.value, 2);
eq('personal year before birthday uses last year', N.compute({ first: 'A', date: '1990-12-20' }, new Date(2026, 11, 8)).personalYear.from.getFullYear(), 2025);
console.log(bad ? `${bad} failed` : 'numerology checks passed'); process.exit(bad ? 1 : 0);
