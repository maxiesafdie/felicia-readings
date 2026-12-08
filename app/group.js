/* Group readings: compares two or more people. Pure, so it runs in Node tests too.
   Pairs: cross-chart aspects (synastry) sorted into harmony and friction, by area of life,
   plus Human Design connections between the two bodygraphs. Groups: element and type mix,
   what the group defines together, and every pair. Original text. */
(function (root) {
  'use strict';
  const E = root.Engine;
  const ELEM = { Aries: 'fire', Leo: 'fire', Sagittarius: 'fire', Taurus: 'earth', Virgo: 'earth', Capricorn: 'earth', Gemini: 'air', Libra: 'air', Aquarius: 'air', Cancer: 'water', Scorpio: 'water', Pisces: 'water' };
  const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Ascendant'];
  const W = { Sun: 3, Moon: 3, Venus: 2.5, Mars: 2, Mercury: 2, Ascendant: 2, Jupiter: 1, Saturn: 1.5 };
  const ORB = { Sun: 7, Moon: 7, Ascendant: 5 };
  const ASP = [[0, 'conjunction'], [60, 'sextile'], [90, 'square'], [120, 'trine'], [180, 'opposition']];
  const AREA = {
    identity: { name: 'Who you are together', bodies: ['Sun', 'Ascendant'] },
    emotions: { name: 'Feelings and care', bodies: ['Moon'] },
    talk: { name: 'Talking and thinking', bodies: ['Mercury'] },
    love: { name: 'Love and desire', bodies: ['Venus', 'Mars'] },
    long: { name: 'Growth and commitment', bodies: ['Jupiter', 'Saturn'] }
  };
  const areaOf = (a, b) => { for (const k of ['emotions', 'love', 'talk', 'identity', 'long']) if (AREA[k].bodies.includes(a) || AREA[k].bodies.includes(b)) return k; return 'identity'; };

  /* ---------- text: pair keys are the two bodies sorted alphabetically ---------- */
  const SYN = {
    'Sun-Sun': ['You recognise each other’s core. Your basic drives point the same way, so it’s easy to cheer each other on.', 'Your core drives want different things. You can admire each other and still need to take turns being the main character.'],
    'Moon-Sun': ['A classic bond: one of you lights the way, the other feels at home in that light. There’s a natural sense of family here.', 'What one of you needs to feel safe can clash with how the other shines. Name your needs out loud instead of expecting them to be guessed.'],
    'Mercury-Sun': ['One of you understands what the other is really about and can put it into words. Good for planning, teaching and talking late.', 'Words can land as criticism of who the other is. Slow down and ask what was meant before reacting.'],
    'Sun-Venus': ['Real affection and appreciation: one of you finds the other genuinely lovely, and it shows. Warm and easy.', 'Tastes and values rub against identity. Affection is there, but one of you may feel the other doesn’t quite approve.'],
    'Mars-Sun': ['You energise each other. Shared projects move fast, and there’s spark and encouragement.', 'Competitive heat. You push each other’s buttons and can butt heads; channel it into a shared goal or a game.'],
    'Jupiter-Sun': ['One of you helps the other grow and believe in themselves. Generous, lucky and expansive together.', 'Big promises, uneven follow-through. You inspire each other, but watch overdoing it or overpromising.'],
    'Saturn-Sun': ['Loyalty and staying power. One of you steadies the other, and this can last for years.', 'One of you can feel judged or held back by the other. Respect is the medicine: say what you value in each other.'],
    'Ascendant-Sun': ['You see each other clearly from the start. Easy to be yourselves around each other.', 'First impressions can mislead. Give each other time beyond your initial read.'],
    'Moon-Moon': ['Your emotional rhythms match. You get each other’s moods without explaining, and comfort comes easily.', 'You need different things to feel okay. What soothes one of you can unsettle the other, so ask instead of assuming.'],
    'Mercury-Moon': ['Feelings and words meet: one of you can talk the other through what they feel. Good listeners for each other.', 'Logic and feeling misfire. One of you wants to fix with words when the other needs to be held.'],
    'Moon-Venus': ['Tender and sweet. You enjoy taking care of each other and making things cosy.', 'Affection is there, but your love languages differ. Learn the other’s and use it.'],
    'Mars-Moon': ['Protective and passionate: one of you stirs the other’s feelings and acts on them.', 'Hot buttons. One of you can feel steamrolled while the other feels smothered; pause before reacting.'],
    'Jupiter-Moon': ['Generous emotional support. You feel safe being big and hopeful with each other.', 'You may indulge each other’s moods. Comfort is lovely; just keep it honest.'],
    'Moon-Saturn': ['Steady and dependable. One of you offers the other a solid place to land.', 'One of you can feel emotionally restricted or unseen. Warmth needs to be said, not just implied.'],
    'Ascendant-Moon': ['You feel at home around each other quickly. Easy closeness.', 'One of you may feel the other doesn’t quite meet their emotional needs at first. It grows with time.'],
    'Mercury-Mercury': ['You think alike, finish each other’s sentences and could talk for hours.', 'Different thinking styles. Conversations can turn into debates; agree on how you’ll disagree.'],
    'Mercury-Venus': ['Sweet talk and shared taste. You enjoy each other’s company and conversation.', 'Words and values don’t always match. Be kind and precise.'],
    'Mars-Mercury': ['Lively, quick, witty exchanges. Good for brainstorming and getting things done.', 'Arguments can get sharp fast. Cool off before you hit send.'],
    'Mercury-Saturn': ['Serious, useful conversations. You help each other think things through properly.', 'One of you can feel shut down or corrected. Make room for half-formed ideas.'],
    'Venus-Venus': ['Shared taste, values and ways of enjoying life. You like the same things and the same pace.', 'You love and enjoy life differently. It can broaden you both if you stay curious.'],
    'Mars-Venus': ['Chemistry. Attraction and desire flow between you, romantic or creative.', 'Attraction with friction: one of you pursues while the other wants a different pace.'],
    'Jupiter-Venus': ['Joyful and generous. You bring out each other’s warmth and good fortune.', 'Lots of fun, sometimes too much. Keep an eye on shared spending and indulgence.'],
    'Saturn-Venus': ['Commitment and loyalty. This one is built to last, slowly.', 'Love can feel conditional or tested. Reassure each other often.'],
    'Ascendant-Venus': ['One of you finds the other’s presence lovely. Easy attraction and appreciation.', 'Style and taste may not match at first glance. Look a little deeper.'],
    'Mars-Mars': ['You move at the same speed and like to act together. Great teammates.', 'Two engines, two directions. Competition and short fuses; pick shared targets.'],
    'Mars-Saturn': ['Discipline meets drive. Together you can work hard and finish things.', 'Stop and go. One of you pushes, the other brakes, and both get frustrated. Agree on a plan.'],
    'Ascendant-Mars': ['One of you motivates the other just by showing up. Energising.', 'One of you can feel provoked by the other’s style. Laugh about it.'],
    'Jupiter-Mercury': ['Big ideas and optimism. You expand each other’s thinking.', 'You get carried away in talk. Ground plans before acting.'],
    'Jupiter-Mars': ['Courage and luck together. Bold moves feel possible.', 'You can egg each other on into overdoing it.'],
    'Jupiter-Jupiter': ['Shared beliefs and a similar sense of what life is for.', 'Different philosophies of life. Respect them.'],
    'Jupiter-Saturn': ['Vision meets structure: a strong partnership for building things.', 'Optimism and caution pull against each other. Both are needed.'],
    'Saturn-Saturn': ['Similar sense of duty and timing. Reliable together.', 'Your life lessons arrive at different times. Be patient with each other’s pace.'],
    'Ascendant-Ascendant': ['Your ways of meeting the world fit together.', 'Different styles out in the world. You may approach things from opposite ends.'],
    'Ascendant-Mercury': ['Easy to talk to from the start.', 'Communication styles differ at first; it gets easier.'],
    'Ascendant-Jupiter': ['One of you brings luck and optimism to the other.', 'One of you may overwhelm the other with enthusiasm.'],
    'Ascendant-Saturn': ['One of you gives the other structure and steadiness.', 'One of you may feel the other is cool or critical at first.']
  };
  const tone = (a, b, type) => {
    if (type === 'trine' || type === 'sextile') return 'harmony';
    if (type === 'square' || type === 'opposition') return 'friction';
    return (a === 'Saturn' || b === 'Saturn' || (a === 'Mars' && b === 'Mars')) ? 'friction' : 'harmony';
  };

  function points(R) {
    const out = [];
    for (const n of BODIES) {
      if (n === 'Ascendant') { if (R.timeKnown) out.push({ name: n, lon: R.chart.angles.asc.lon, sign: R.chart.angles.asc.sign }); continue; }
      if (n === 'Moon' && !R.timeKnown && !R.moonSignStable) continue;
      const b = R.chart.bodies.find(x => x.name === n); out.push({ name: n, lon: b.lon, sign: b.sign });
    }
    return out;
  }
  const diff = (x, y) => { const d = Math.abs(((x - y) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };

  /* A pair: aRef and bRef are {name, R}. */
  function pair(A, B) {
    const asps = [];
    for (const p of points(A.R)) for (const q of points(B.R)) {
      if (p.name === 'Ascendant' && q.name === 'Ascendant') continue;
      const max = ((ORB[p.name] || 5) + (ORB[q.name] || 5)) / 2, d = diff(p.lon, q.lon);
      for (const [ang, type] of ASP) {
        const orb = Math.abs(d - ang); if (orb > max) continue;
        const key = [p.name, q.name].sort().join('-'), t = tone(p.name, q.name, type);
        const weight = W[p.name] * W[q.name] * (0.5 + 0.5 * (1 - orb / max));
        asps.push({ a: p.name, b: q.name, aWho: A.name, bWho: B.name, type, orb, tone: t, weight, area: areaOf(p.name, q.name), key, text: (SYN[key] || [])[t === 'harmony' ? 0 : 1] || generic(p.name, q.name, t) });
      }
    }
    asps.sort((x, y) => y.weight - x.weight);
    const sum = t => asps.filter(a => a.tone === t).reduce((s, a) => s + a.weight, 0);
    const H = sum('harmony'), F = sum('friction');
    const scale = v => Math.max(4, Math.min(100, Math.round(100 * (1 - Math.exp(-v / 40)))));
    const areas = Object.keys(AREA).map(k => { const xs = asps.filter(a => a.area === k); const h = xs.filter(a => a.tone === 'harmony').reduce((s, a) => s + a.weight, 0), f = xs.filter(a => a.tone === 'friction').reduce((s, a) => s + a.weight, 0);
      return { key: k, name: AREA[k].name, harmony: scale(h * 1.6), friction: scale(f * 1.6), count: xs.length, verdict: !xs.length ? 'quiet' : h > f * 1.3 ? 'easy' : f > h * 1.3 ? 'work' : 'mixed' }; });
    return { a: A, b: B, aspects: asps, harmony: scale(H), friction: scale(F), areas, elements: elementLine(A, B), design: designLink(A.R.hd, B.R.hd, A.name, B.name), summary: summaryLine(A, B, H, F, asps) };
  }
  function generic(a, b, t) {
    return t === 'harmony' ? `${a} and ${b} support each other here: an easy exchange you can lean on.` : `${a} and ${b} rub here: a growth point that asks for patience and honesty.`;
  }
  function elementLine(A, B) {
    const s = x => x.R.chart.bodies[0].sign, ea = ELEM[s(A)], eb = ELEM[s(B)];
    const good = { fire: 'air', air: 'fire', earth: 'water', water: 'earth' };
    if (ea === eb) return `Both Suns are ${ea} signs (${s(A)} and ${s(B)}), so you share a basic temperament and pace.`;
    if (good[ea] === eb) return `Your Suns are ${ea} (${s(A)}) and ${eb} (${s(B)}), elements that feed each other: ${ea === 'fire' || eb === 'fire' ? 'air fans fire, fire warms air' : 'water softens earth, earth holds water'}.`;
    return `Your Suns are ${ea} (${s(A)}) and ${eb} (${s(B)}), elements with different instincts. That’s not a problem; it means you learn from each other’s way of doing things.`;
  }
  function summaryLine(A, B, H, F, asps) {
    const top = asps[0];
    const lead = H > F * 1.4 ? 'This is an easy connection: much more flows between you than grinds.' : F > H * 1.4 ? 'This connection has more friction than flow. That often means growth, attraction and strong feelings, and it asks for patience.' : 'This connection mixes real ease with real friction, which tends to keep things interesting.';
    return top ? `${lead} The strongest thread is ${A.name}’s ${top.a} ${top.type} ${B.name}’s ${top.b}.` : `${lead}`;
  }

  /* ---------- Human Design between two or more people ---------- */
  const gatesOf = H => new Set(H.gates);
  const definedKeys = H => new Set(H.channels.map(c => c.key));
  const CENTERS = Object.keys(E.CENTER_GATES);
  function centersFrom(gates) {
    const def = new Set(), chans = [];
    for (const [a, b] of E.CHANNELS) if (gates.has(a) && gates.has(b)) { def.add(E.GATE_CENTER[a]); def.add(E.GATE_CENTER[b]); chans.push(`${a}-${b}`); }
    return { centers: def, channels: chans };
  }
  function designLink(Ha, Hb, an, bn) {
    const ga = gatesOf(Ha), gb = gatesOf(Hb), da = definedKeys(Ha), db = definedKeys(Hb), out = { electro: [], companion: [], dominance: [], compromise: [] };
    for (const [x, y] of E.CHANNELS) {
      const k = `${x}-${y}`, name = E.CHANNEL_NAMES[k], aFull = da.has(k), bFull = db.has(k);
      const aAny = ga.has(x) || ga.has(y), bAny = gb.has(x) || gb.has(y);
      if (aFull && bFull) out.companion.push({ key: k, name });
      else if (aFull || bFull) { const who = aFull ? an : bn, other = aFull ? bn : an, oAny = aFull ? bAny : aAny; (oAny ? out.compromise : out.dominance).push({ key: k, name, who, other }); }
      else if ((ga.has(x) && gb.has(y)) || (ga.has(y) && gb.has(x))) out.electro.push({ key: k, name });
    }
    const together = centersFrom(new Set([...ga, ...gb]));
    out.newCenters = [...together.centers].filter(c => !Ha.centers.find(x => x.name === c).defined && !Hb.centers.find(x => x.name === c).defined);
    out.openTogether = CENTERS.filter(c => !together.centers.has(c));
    return out;
  }

  /* ---------- the whole group ---------- */
  function group(members) {
    const pairs = [];
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) pairs.push(pair(members[i], members[j]));
    const count = (f) => { const c = {}; for (const m of members) { const v = f(m); if (v) c[v] = (c[v] || 0) + 1; } return c; };
    const elements = { fire: 0, earth: 0, air: 0, water: 0 };
    for (const m of members) for (const p of points(m.R).filter(p => ['Sun', 'Moon', 'Ascendant'].includes(p.name))) elements[ELEM[p.sign]]++;
    const types = count(m => m.R.hd.type);
    const all = new Set(); members.forEach(m => m.R.hd.gates.forEach(g => all.add(g)));
    const together = centersFrom(all);
    const definedBy = CENTERS.map(c => ({ name: c, people: members.filter(m => m.R.hd.centers.find(x => x.name === c).defined).map(m => m.name), together: together.centers.has(c) }));
    return { members, pairs, elements, types, definedBy, openTogether: CENTERS.filter(c => !together.centers.has(c)) };
  }

  const ELEMENT_TEXT = {
    fire: 'Fire brings enthusiasm, courage and the spark to start things.', earth: 'Earth brings steadiness, practicality and follow-through.',
    air: 'Air brings ideas, conversation and perspective.', water: 'Water brings feeling, intuition and care.'
  };
  const CENTER_GROUP = {
    Head: ['Inspiration and questions flow through this group.', 'No one carries steady inspiration, so the group borrows it from outside: books, teachers, new people.'],
    Ajna: ['The group has a consistent way of thinking things through.', 'The group stays open-minded and may struggle to settle on one view.'],
    Throat: ['This group can speak and act; things get said and done.', 'Nobody reliably voices things, so meetings may drift until someone from outside steps in.'],
    G: ['The group has a shared sense of direction and identity.', 'The group lacks a fixed direction and is shaped by where it meets and who joins.'],
    Heart: ['There’s willpower here to make and keep promises together.', 'Be careful with group commitments: nobody carries consistent willpower.'],
    Spleen: ['The group has an instinct for what’s healthy and safe.', 'The group may hold on to things past their time; check in on what’s still good for everyone.'],
    Sacral: ['There’s steady life-force energy here to work and play together.', 'Without sacral energy, the group tires easily. Keep gatherings short and restful.'],
    'Solar Plexus': ['The group moves through emotional waves together. Give big group decisions time.', 'The group is emotionally open and picks up the mood of the room.'],
    Root: ['The group has drive and can handle pressure and deadlines.', 'The group feels outside pressure strongly; keep the pace kind.']
  };
  const DESIGN_TEXT = {
    electro: 'Electromagnetic: each of you has one half of this channel, so together you complete it. It feels like attraction, a click, and sometimes friction, because together you’re something neither is alone.',
    companion: 'Companionship: you both define this channel, so you understand each other here without effort. Easy friendship energy.',
    dominance: 'Dominance: one of you defines this and the other is fully open to it, so the open person learns this energy through the other. It can feel like being led.',
    compromise: 'Compromise: one of you defines this and the other has just one gate of it. The one with the single gate may feel they have to bend; naming it helps.'
  };


  /* ---------- right now: profections, personal years and shared transits ---------- */
  const HOUSE_THEME = { 1: 'a fresh start and their own direction', 2: 'money, security and self-worth', 3: 'learning, writing and conversation', 4: 'home, family and roots',
    5: 'joy, romance and creativity', 6: 'work, health and daily routines', 7: 'partnership and one-to-one relationships', 8: 'depth, intimacy and shared resources',
    9: 'travel, study and the search for meaning', 10: 'career, calling and public life', 11: 'friends, community and future hopes', 12: 'rest, endings and the inner life' };
  const PERSONAL = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Ascendant', 'Midheaven', 'North Node'];
  const SLOW = ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'North Node'];
  const SHARED_TONE = {
    Mars: 'There’s heat in the air for both: good for doing something together, easy to snap at each other.',
    Jupiter: 'Luck and growth are touching several of you at once. A good season to start something together.',
    Saturn: 'Several of you are being asked to get serious at the same time. Be patient with each other; everyone is carrying weight.',
    Uranus: 'Change is hitting more than one of you at once. Expect plans to shift and give each other room to surprise.',
    Neptune: 'More than one of you is in a dreamy, uncertain stretch. Check in rather than assume; be gentle with decisions.',
    Pluto: 'Deep change is moving through more than one of you. This can bond you, if you let each other transform.',
    'North Node': 'A turning point is touching more than one of you. Meetings and choices now can feel fated.'
  };
  const plural = (n, one, many) => n === 1 ? one : many;
  function now(members) {
    const NUMO = root.Numerology;
    const people = members.map(m => {
      const pr = m.R.profection || null, py = NUMO ? NUMO.compute(m.person).personalYear.value : null;
      const slow = m.R.transits.aspects.filter(a => SLOW.includes(a.transit) && PERSONAL.includes(a.natal)).sort((x, y) => SLOW.indexOf(y.transit) - SLOW.indexOf(x.transit) || x.orb - y.orb);
      return { name: m.name, year: pr && { house: pr.house, sign: pr.sign, timeLord: pr.timeLord, theme: HOUSE_THEME[pr.house] }, py, big: slow[0] || null, slow };
    });
    // shared year themes
    const byHouse = {}, byLord = {}, byPy = {};
    for (const p of people) { if (p.year) { (byHouse[p.year.house] = byHouse[p.year.house] || []).push(p.name); (byLord[p.year.timeLord] = byLord[p.year.timeLord] || []).push(p.name); } if (p.py) (byPy[p.py] = byPy[p.py] || []).push(p.name); }
    const themes = [];
    for (const [h, ns] of Object.entries(byHouse)) if (ns.length > 1) themes.push(`${list(ns)} ${ns.length === 2 ? 'are both' : 'are all'} in ${E_ord(+h)} house years, so ${HOUSE_THEME[h]} is a shared focus right now.`);
    for (const [l, ns] of Object.entries(byLord)) if (ns.length > 1) themes.push(`${the(l).replace(/^t/, "T")} rules the year for ${list(ns)}. Whatever ${the(l)} is doing in the sky affects ${ns.length === 2 ? 'both of them' : 'all of them'} at once.`);
    for (const [n, ns] of Object.entries(byPy)) if (ns.length > 1) themes.push(`${list(ns)} share a personal year ${n} in numerology, so ${ns.length === 2 ? 'they’re' : 'they’re all'} moving through the same chapter.`);
    // shared transits: one transiting planet touching two or more people
    const byPlanet = {};
    people.forEach(p => { const seen = new Set(); for (const a of p.slow) { if (seen.has(a.transit)) continue; seen.add(a.transit); (byPlanet[a.transit] = byPlanet[a.transit] || []).push({ who: p.name, a }); } });
    const shared = Object.entries(byPlanet).filter(([, xs]) => xs.length > 1).sort((x, y) => SLOW.indexOf(y[0]) - SLOW.indexOf(x[0]))
      .map(([planet, xs]) => ({ planet, hits: xs, text: SHARED_TONE[planet] }));
    const timed = people.filter(p => p.year).length;
    const summary = !timed ? 'Without birth times, yearly themes can’t be worked out, so this view leans on numerology and transits.'
      : themes.length || shared.length ? `${themes.length ? 'Your timing overlaps' : 'Your yearly themes differ'}${shared.length ? `, and ${shared.length} ${plural(shared.length, 'planet is', 'planets are')} touching more than one of you right now.` : '.'}`
      : 'Each of you is in a different chapter right now. That’s useful: you can lend each other perspective from outside your own season.';
    return { people, themes, shared, summary };
  }
  const the = n => n === 'Sun' || n === 'Moon' ? 'the ' + n : n;
  const E_ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
  const list = ns => ns.length < 3 ? ns.join(' and ') : ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1];
  root.Group = { pair, group, points, now, HOUSE_THEME, ELEMENT_TEXT, CENTER_GROUP, DESIGN_TEXT, AREA, ELEM };
})(typeof self !== 'undefined' ? self : this);
