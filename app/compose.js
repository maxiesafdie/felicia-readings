/* Composes a personal written reading from an Engine.compute() result.
   Pure: returns plain strings, so the same text feeds the Reading tab, the tap-to-read sheets and Copy. */
(function (root) {
  'use strict';
  const T = root.Readings, M = root.Meanings;
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const first = s => s.split(',')[0];
  const PERSONAL = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant'];

  function body(R, name) {
    const C = R.chart;
    if (name === 'Ascendant') return { name, sign: C.angles.asc.sign, text: C.angles.asc.text, house: 1 };
    if (name === 'Midheaven') return { name, sign: C.angles.mc.sign, text: C.angles.mc.text, house: C.angles.mc.house };
    return C.bodies.find(b => b.name === name);
  }
  function houseLine(R, b) {
    if (!R.timeKnown || !b.house || b.name === 'Ascendant') return '';
    return ` It lives in your ${ord(b.house)} house, so you’ll feel it most in ${M.HOUSES[b.house].arena}.`;
  }
  const retro = b => b.retrograde ? ' It was retrograde when you were born, so this part of you tends to work inward first: you process privately and come to your own way of doing it.' : '';

  /* One personal paragraph for any body or angle. */
  function placement(R, name) {
    const b = body(R, name); if (!b) return '';
    if (name === 'Sun') return T.SUN[b.sign] + houseLine(R, b);
    if (name === 'Moon') {
      if (!R.timeKnown && !R.moonSignStable) return `Your Moon changed sign on the day you were born, so it was in ${R.moonSigns.join(' or ')} depending on the time. ${R.moonSigns.map(s => `If ${s}: ${T.MOON[s]}`).join(' ')}`;
      return T.MOON[b.sign] + houseLine(R, b);
    }
    if (name === 'Ascendant') return T.RISING[b.sign];
    if (name === 'Midheaven') return `Your Midheaven is in ${b.sign}, in your ${ord(b.house)} house. Your public path and calling carry ${b.sign} qualities, and over time people come to know you for ${M.SIGNS[b.sign].gift}.`;
    const f = T.FACET[b.sign];
    if (T.PLANET_LEAD[name]) return `${cap(name)} in ${b.sign}. ${T.PLANET_LEAD[name](f)}${houseLine(R, b)}${retro(b)}`;
    if (T.OUTER[name]) {
      const h = R.timeKnown ? ` What’s personal is the house: it falls in your ${ord(b.house)}, so ${M.HOUSES[b.house].arena} are where you meet ${first(M.PLANETS[name].short)}, and where change in your life can be ${name === 'Uranus' ? 'sudden and freeing' : name === 'Neptune' ? 'gentle, mysterious and spiritual' : 'deep and lasting'}.` : '';
      return `${name} in ${b.sign}. ${T.OUTER[name]}${h}${retro(b)}`;
    }
    return '';
  }

  function aspectText(R, a) {
    const pa = M.PLANETS[a.a], pb = M.PLANETS[a.b];
    return `${cap(first(pa.short))} and ${first(pb.short)} ${M.ASPECTS[a.type].dyn}. ${T.ASPECT_FEEL[a.type]}${a.orb < 1.5 ? ' This one is tight, so it’s a loud theme in your chart.' : ''}`;
  }
  function keyAspects(R, n = 6) {
    return R.chart.aspects.filter(a => PERSONAL.includes(a.a) || PERSONAL.includes(a.b))
      .filter(a => !/Node/.test(a.a + a.b)).sort((x, y) => x.orb - y.orb).slice(0, n);
  }

  /* ---------- Human Design ---------- */
  function hdType(R) { const t = T.HD_TYPE[R.hd.type]; return [t.essence, t.daily, t.practice]; }
  function hdAuth(R) { return T.HD_AUTH[R.hd.authority]; }
  function hdProfile(R) {
    const [a, b] = R.hd.profile.split('/');
    const [nm, ...rest] = (T.PROFILE[R.hd.profile] || '').split(': ');
    return `Your ${R.hd.profile} profile pairs the ${nm.replace(' and ', ' and the ')}. ${cap(rest.join(': '))} Your conscious line ${a} is ${T.HD_LINE[a]} Your unconscious line ${b} is ${T.HD_LINE[b]}`;
  }
  function hdCenters(R) {
    const def = R.hd.centers.filter(c => c.defined), open = R.hd.centers.filter(c => !c.defined);
    const lead = def.length ? `Your defined centers are ${list(def.map(c => c.name))}. These are consistent: you broadcast them, and people can rely on them in you.` : 'All of your centers are open.';
    const oq = open.length ? ` Your open centers, ${list(open.map(c => c.name))}, are where you take in and amplify the world around you. They aren’t weaknesses; they’re where you grow wise about other people.` : '';
    return lead + oq;
  }
  function center(R, name) { const c = R.hd.centers.find(x => x.name === name), t = T.CENTER[name]; return { general: t.what, mine: c.defined ? t.def : t.open, defined: c.defined }; }
  function channel(key) { return T.CHANNEL[key] || M.CHANNELS[key] || ''; }
  function gate(n) { return T.GATE[n] || ''; }

  /* ---------- time ---------- */
  function year(R, P) {
    const lord = R.chart.bodies.find(b => b.name === P.timeLord);
    return [T.YEAR[P.house], `${T.TIME_LORD[P.timeLord]} In your chart ${the(P.timeLord)} sits in ${lord.sign} in your ${ord(lord.house)} house, so ${M.HOUSES[lord.house].arena} are part of the story too.${lord.retrograde ? ' It was retrograde at your birth, so the year may ask you to revisit and revise.' : ''}`];
  }
  const the = n => /^(Sun|Moon)$/.test(n) ? 'the ' + n : n;
  const day = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  function transit(R, a, withPlanet = true) {
    const now = Date.now(), fut = a.exacts.filter(d => d.getTime() > now), past = a.exacts.filter(d => d.getTime() <= now);
    const when = fut.length ? ` It’s exact on ${list(fut.map(day))}${past.length ? `, after an earlier pass on ${list(past.map(day))}` : ''}, and in orb until ${day(a.end)}.`
      : past.length ? ` It was exact on ${list(past.map(day))} and is fading by ${day(a.end)}.` : a.closest ? ` It comes closest around ${day(a.closest.at)} without quite going exact.` : '';
    const n = R.chart.bodies.find(b => b.name === a.natal), where = R.timeKnown && n && n.house ? ` In your chart that touches ${M.HOUSES[n.house].arena}.` : '';
    return `${cap(the(a.transit))} ${T.TRANSIT_ASPECT[a.type]} your natal ${a.natal}, ${M.PLANETS[a.natal].short}.${where}${when}${withPlanet ? ' ' + (T.TRANSITING[a.transit] || '') : ''}`;
  }
  const SLOW = ['Pluto', 'Neptune', 'Uranus', 'Saturn', 'Jupiter', 'North Node', 'Mars', 'Venus', 'Mercury', 'Sun', 'Moon'];
  function keyTransits(R, n = 6) {
    return R.transits.aspects.slice().sort((x, y) => SLOW.indexOf(x.transit) - SLOW.indexOf(y.transit) || x.orb - y.orb).slice(0, n);
  }
  function list(a) { return a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  /* ---------- the whole reading ---------- */
  function reading(R, profection) {
    const H = R.hd, C = R.chart, S = [];
    const big = [{ h: `Sun in ${body(R, 'Sun').sign}`, info: 'body:Sun', p: [placement(R, 'Sun')] },
      { h: R.timeKnown || R.moonSignStable ? `Moon in ${body(R, 'Moon').sign}` : 'Your Moon', info: 'body:Moon', p: [placement(R, 'Moon')] }];
    if (R.timeKnown) big.push({ h: `${body(R, 'Ascendant').sign} rising`, info: 'body:Ascendant', p: [placement(R, 'Ascendant')] });
    S.push({ id: 'big3', title: 'Your big three', intro: 'Your Sun is who you are becoming, your Moon is what you need, and your rising sign is how you meet the world.', blocks: big });

    S.push({ id: 'design', title: 'Your design', intro: `Human Design blends astrology, the I Ching, the chakras and more into a map of how your energy works. Think of it as an experiment to try, not a rulebook.`, blocks: [
      { h: H.type, info: 'hd:type', p: hdType(R) },
      { h: `${H.authority} authority`, info: 'hd:authority', p: [hdAuth(R)] },
      { h: `${H.profile} profile`, info: 'hd:profile', p: [hdProfile(R)] },
      { h: 'Your centers', p: [hdCenters(R)] },
      ...(H.channels.length ? [{ h: H.channels.length === 1 ? 'Your channel' : 'Your channels', p: H.channels.map(c => `${c.key}, the Channel of ${c.name}. ${channel(c.key)}`) }] : []),
      { h: 'Your life theme', info: 'hd:cross', p: [`Your incarnation cross is ${H.cross.text}, built from your Sun and Earth gates: ${H.cross.gates.map(n => `${n} (${gate(n).split(':')[0].toLowerCase()})`).join(', ')}. It comes into focus on its own as you live by your strategy and authority.`] }
    ] });

    const pl = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'North Node'];
    if (R.timeKnown) pl.push('Midheaven');
    S.push({ id: 'planets', title: 'Your planets', intro: 'Each planet is a part of you; its sign is the style, and its house is the part of life where it plays out.', blocks: pl.map(n => ({ h: `${n} in ${body(R, n).sign}${R.timeKnown && body(R, n).house ? `, ${ord(body(R, n).house)} house` : ''}`, info: `body:${n}`, p: [placement(R, n)] })) });

    const asp = keyAspects(R);
    if (asp.length) S.push({ id: 'aspects', title: 'How the parts of you talk', intro: 'Aspects are the angles between planets: where parts of you cooperate, rub, or blend. These are your closest ones.', blocks: asp.map(a => ({ h: `${a.a} ${a.type} ${a.b}`, info: `aspect:${C.aspects.indexOf(a)}`, p: [aspectText(R, a)] })) });

    if (R.timeKnown && profection) S.push({ id: 'year', title: 'This year', intro: `From ${profection.start.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}, your ${ord(profection.age)} birthday year.`, blocks: [{ h: `A ${ord(profection.house)} house year, ruled by ${profection.timeLord}`, info: `year:${profection.age}`, p: year(R, profection) }] });

    const tr = keyTransits(R);
    S.push({ id: 'now', title: 'Right now', intro: tr.length ? 'The slowest transits shape the season; the quick ones colour the week. Here are the biggest ones touching your chart.' : 'A quiet sky for you at the moment: no close transits.', blocks: tr.map((a, i) => ({ h: `${a.transit} ${a.type} your ${a.natal}`, info: `transit:${R.transits.aspects.indexOf(a)}`, p: [transit(R, a, tr.findIndex(x => x.transit === a.transit) === i)] })) });
    return S;
  }

  function plainText(name, S) {
    return [name, ''].concat(...S.map(s => [s.title.toUpperCase(), s.intro, '', ...s.blocks.flatMap(b => [b.h, ...b.p, ''])])).join('\n');
  }

  root.Compose = { reading, plainText, placement, aspectText, hdType, hdAuth, hdProfile, hdCenters, center, channel, gate, year, transit, keyAspects, keyTransits, ord };
})(typeof self !== 'undefined' ? self : this);
