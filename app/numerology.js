/* Numerology (Pythagorean). Pure, so it runs in Node tests too. Original text.
   Numbers reduce to 1-9, keeping the master numbers 11, 22 and 33. */
(function (root) {
  'use strict';
  const MASTER = new Set([11, 22, 33]);
  const digits = n => String(n).split('').reduce((s, d) => s + +d, 0);
  function reduce(n, keepMaster = true) { const path = [n]; while (n > 9 && !(keepMaster && MASTER.has(n))) { n = digits(n); path.push(n); } return { value: n, path }; }
  const KARMIC = new Set([13, 14, 16, 19]);
  const karmicIn = path => path.find(x => KARMIC.has(x)) || null;
  const LETTER = c => ((c.charCodeAt(0) - 65) % 9) + 1; // A=1 ... I=9, J=1 ...
  const clean = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
  /* Y counts as a vowel when it isn't next to another vowel (Lynn, Mary), and as a consonant next to one (Yolanda, Kaye). */
  function vowelsOf(word) {
    const w = clean(word), out = [], isV = c => !!c && 'AEIOU'.includes(c);
    for (let i = 0; i < w.length; i++) {
      const c = w[i];
      if (isV(c)) out.push(true);
      else if (c === 'Y') out.push(!(isV(w[i - 1]) || isV(w[i + 1])));
      else out.push(false);
    }
    return out;
  }
  function nameNumber(name, pick) { // pick: 'all' | 'vowels' | 'consonants'; each name part reduced, then summed
    const parts = String(name || '').split(/\s+/).filter(p => clean(p)); if (!parts.length) return null;
    let total = 0, raw = 0;
    for (const p of parts) { const w = clean(p), v = vowelsOf(p); let s = 0; for (let i = 0; i < w.length; i++) if (pick === 'all' || (pick === 'vowels') === v[i]) s += LETTER(w[i]); raw += s; total += reduce(s).value; }
    const r = reduce(total); return { ...r, raw, karmic: karmicIn([raw, total, ...r.path]) };
  }

  function compute(person, today = new Date()) {
    const [y, m, d] = person.date.split('-').map(Number);
    const ry = reduce(digits(y)).value, rm = reduce(m).value, rd = reduce(d).value;
    const lpSum = ry + rm + rd, lp = reduce(lpSum);
    const name = (person.birthName || `${person.first || ''} ${person.last || ''}`).trim();
    const expression = nameNumber(name, 'all'), soul = nameNumber(name, 'vowels'), personality = nameNumber(name, 'consonants');
    const maturity = expression ? reduce(lp.value + expression.value) : null;
    // personal year runs birthday to birthday
    let yr = today.getFullYear(); if (today < new Date(yr, m - 1, d)) yr--;
    const py = reduce(rm + rd + reduce(digits(yr)).value, false);
    const pm = reduce(py.value + today.getMonth() + 1, false);
    return {
      lifePath: { ...lp, karmic: karmicIn([lpSum, ...lp.path]), parts: { month: rm, day: rd, year: ry, raw: { month: m, day: d, year: y } } },
      birthday: { ...reduce(d), raw: d, karmic: KARMIC.has(d) ? d : null },
      expression, soul, personality, maturity,
      personalYear: { ...py, from: new Date(yr, m - 1, d), to: new Date(yr + 1, m - 1, d) },
      personalMonth: pm, name
    };
  }

  /* ---------- text ---------- */
  const NUM = {
    1: { word: 'The pioneer', core: 'One is the beginning: independence, will, originality and the courage to go first. Its shadow is going it alone or needing to be right.' },
    2: { word: 'The peacemaker', core: 'Two is partnership: sensitivity, diplomacy, patience and the gift of bringing people together. Its shadow is self-doubt and disappearing to keep the peace.' },
    3: { word: 'The creator', core: 'Three is expression: joy, words, art, humour and social sparkle. Its shadow is scattering energy or hiding feelings behind charm.' },
    4: { word: 'The builder', core: 'Four is structure: steadiness, hard work, loyalty and building things that last. Its shadow is rigidity and all work, no play.' },
    5: { word: 'The adventurer', core: 'Five is freedom: change, curiosity, travel, the senses and adaptability. Its shadow is restlessness and running from commitment.' },
    6: { word: 'The nurturer', core: 'Six is love and responsibility: home, family, care, beauty and community. Its shadow is over-giving and trying to fix everyone.' },
    7: { word: 'The seeker', core: 'Seven is the inner life: depth, study, intuition, spirituality and solitude. Its shadow is isolation and overthinking.' },
    8: { word: 'The powerhouse', core: 'Eight is mastery in the material world: ambition, leadership, money and authority, used well. Its shadow is control and measuring worth by success.' },
    9: { word: 'The humanitarian', core: 'Nine is completion: compassion, wisdom, generosity and serving something bigger. Its shadow is martyrdom and struggling to let go.' },
    11: { word: 'The intuitive (master 11)', core: 'Eleven is a master number: heightened intuition, inspiration and sensitivity, a messenger who lights the way for others. It carries Two’s gentleness with an electric charge, and can feel like nervous energy until it’s grounded.' },
    22: { word: 'The master builder (master 22)', core: 'Twenty-two is a master number: big visions made real, practical genius on a large scale. It carries Four’s steadiness with a much bigger blueprint, and can feel like pressure until you trust your pace.' },
    33: { word: 'The master teacher (master 33)', core: 'Thirty-three is the rarest master number: compassionate service, healing and teaching through love. It carries Six’s care at a collective scale; the lesson is to care without carrying everyone.' }
  };
  const POSITION = {
    lifePath: { title: 'Life path', what: 'Your life path number comes from your full birth date. It’s the most important number in numerology: the main lesson and direction of your life, the road you walk whatever else changes.', lead: 'Your life path is about' },
    birthday: { title: 'Birthday number', what: 'Your birthday number comes from the day of the month you were born. It’s a special gift or talent you carry, a tool for walking your life path.', lead: 'Your birthday gift is' },
    expression: { title: 'Expression', what: 'Your expression (or destiny) number comes from every letter of your name. It shows your natural abilities and how you tend to express yourself in the world.', lead: 'Your natural way of expressing yourself is' },
    soul: { title: 'Soul urge', what: 'Your soul urge (or heart’s desire) number comes from the vowels in your name. It describes what you want deep down, what truly fulfils you.', lead: 'Deep down, your heart wants' },
    personality: { title: 'Personality', what: 'Your personality number comes from the consonants in your name. It’s the outer layer: how people tend to see you before they know you well.', lead: 'People first meet you as' },
    maturity: { title: 'Maturity', what: 'Your maturity number adds your life path and expression. It describes who you grow into, usually felt more strongly from your late thirties onward.', lead: 'As you mature, you grow into' },
    personalYear: { title: 'Personal year', what: 'Your personal year number changes every birthday and runs in a nine-year cycle. It sets the theme of your current year.', lead: '' },
    personalMonth: { title: 'Personal month', what: 'Your personal month number refines the personal year for this calendar month.', lead: '' }
  };
  const FOCUS = { // short phrase per number used after a position lead
    1: 'independence, initiative and becoming your own person', 2: 'partnership, sensitivity and the quiet power of cooperation', 3: 'creativity, joy and self-expression',
    4: 'building something solid through steady, devoted effort', 5: 'freedom, change and experiencing life fully', 6: 'love, responsibility and caring for the people around you',
    7: 'understanding, inner wisdom and trusting your own depth', 8: 'power, achievement and handling the material world with integrity', 9: 'compassion, completion and giving back',
    11: 'intuition and inspiring others with what you sense', 22: 'turning big visions into something real for many people', 33: 'healing and teaching through love'
  };
  const YEAR = {
    1: 'A 1 personal year is a fresh start: the first year of a new nine-year cycle. Plant seeds, begin things and act on your own behalf.',
    2: 'A 2 personal year is slow and relational. Seeds are under the soil; patience, partnership and small steps matter more than big moves.',
    3: 'A 3 personal year is social and creative. Say yes to fun, express yourself, and let what you started grow in the open.',
    4: 'A 4 personal year is for building. Work steadily, get organised, tend to your body and your foundations.',
    5: 'A 5 personal year brings change and movement. Expect the unexpected, travel if you can, and stay flexible.',
    6: 'A 6 personal year centres on home, love and responsibility. Relationships and family ask for care; beauty and service feel good.',
    7: 'A 7 personal year turns inward. Rest, study, reflect and trust your intuition; outer results may wait.',
    8: 'An 8 personal year is about power and harvest: career, money and recognition, earned by the work of the last few years.',
    9: 'A 9 personal year closes the cycle. Finish, forgive, clear out and give back, making room for next year’s new beginning.'
  };
  const KARMIC_TEXT = {
    13: 'Karmic debt 13: a lesson in steady work. Shortcuts tend to backfire; patience and discipline pay off.',
    14: 'Karmic debt 14: a lesson in freedom with moderation. Change is good; excess isn’t.',
    16: 'Karmic debt 16: a lesson in humility and rebuilding. When something falls apart, something truer gets built.',
    19: 'Karmic debt 19: a lesson in independence balanced with asking for help.'
  };
  /* life path compatibility: the classic natural-match families */
  const FAMILY = [[1, 5, 7], [2, 4, 8], [3, 6, 9]];
  const base = n => n > 9 ? digits(n) : n;
  function match(a, b) {
    const x = base(a), y = base(b);
    if (x === y) return { tone: 'same', text: `You share the same life path number (${a === b ? a : `${a} and ${b}`}). You understand each other’s direction instantly, and you may also mirror each other’s blind spots.` };
    if (FAMILY.some(f => f.includes(x) && f.includes(y))) return { tone: 'match', text: `Life paths ${a} and ${b} are natural matches in numerology: your life lessons run along compatible lines.` };
    return { tone: 'contrast', text: `Life paths ${a} and ${b} come at life from different angles. That can be a great balance, as long as you respect each other’s pace and priorities.` };
  }
  function about(pos, r) { const p = POSITION[pos]; if (pos === 'personalYear') return YEAR[base(r.value)]; if (pos === 'personalMonth') return `This month carries the energy of ${r.value}: ${FOCUS[r.value]}.`; return `${p.lead} ${FOCUS[r.value]}. ${NUM[r.value].core}`; }

  root.Numerology = { compute, reduce, match, about, NUM, POSITION, FOCUS, YEAR, KARMIC_TEXT };
})(typeof self !== 'undefined' ? self : this);
