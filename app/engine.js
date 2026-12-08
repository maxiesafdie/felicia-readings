/* Chart engine: natal chart (whole sign), Human Design, annual profections, transits.
   Pure functions. Works in the browser (global Astronomy) and in Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('astronomy-engine'));
  else root.Engine = factory(root.Astronomy);
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';
  const ENGINE_VERSION = '1.0.0';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const norm = x => ((x % 360) + 360) % 360;
  const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const RULER = ['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
  const PLANETS = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'];

  /* ---------- time ---------- */
  // Offset (minutes) of an IANA zone at a UTC instant, using the browser's tz database.
  function tzOffsetMinutes(utcMs, tz) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = {}; for (const x of f.formatToParts(new Date(utcMs))) p[x.type] = x.value;
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
  }
  // Local wall-clock time in a zone -> UTC Date. Handles DST gaps/overlaps by picking the earlier offset.
  function localToUtc(y, mo, d, h, mi, tz) {
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    let off = tzOffsetMinutes(guess, tz);
    let utc = guess - off * 60000;
    const off2 = tzOffsetMinutes(utc, tz);
    if (off2 !== off) utc = guess - off2 * 60000;
    return { date: new Date(utc), offsetMinutes: tzOffsetMinutes(utc, tz) };
  }

  /* ---------- positions ---------- */
  function lonOf(body, date) {
    if (body === 'Sun') return A.SunPosition(date).elon;
    if (body === 'Moon') return A.EclipticGeoMoon(date).lon;
    return A.Ecliptic(A.GeoVector(A.Body[body], date, true)).elon;
  }
  // True (osculating) lunar node in the true ecliptic of date.
  function trueNode(date) {
    const s = A.RotateState(A.Rotation_EQJ_ECT(date), A.GeoMoonState(date));
    const hx = s.y * s.vz - s.z * s.vy, hy = s.z * s.vx - s.x * s.vz;
    return norm(Math.atan2(hx, -hy) * R2D);
  }
  function bodyLon(name, date) { return name === 'North Node' ? trueNode(date) : norm(lonOf(name, date)); }
  function speed(name, date) { // degrees per day
    const a = bodyLon(name, new Date(date.getTime() - 43200000)), b = bodyLon(name, new Date(date.getTime() + 43200000));
    let d = b - a; if (d > 180) d -= 360; if (d < -180) d += 360; return d;
  }
  function angles(date, lat, lon) {
    const t = A.MakeTime(date);
    const eps = A.e_tilt(t).tobl * D2R;
    const ramc = norm(A.SiderealTime(t) * 15 + lon) * D2R, phi = lat * D2R;
    const mc = norm(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) * R2D);
    const asc = norm(Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) * R2D);
    return { asc, mc };
  }
  const signOf = lon => Math.floor(norm(lon) / 30);
  function fmtDeg(lon) {
    const l = norm(lon), s = signOf(l); let d = l - s * 30, deg = Math.floor(d), min = Math.round((d - deg) * 60);
    if (min === 60) { deg++; min = 0; }
    return { sign: SIGNS[s], deg, min, text: `${deg}°${String(min).padStart(2, '0')}′ ${SIGNS[s]}` };
  }

  /* ---------- aspects ---------- */
  const ASPECTS = [
    { name: 'conjunction', angle: 0, orb: 8 }, { name: 'sextile', angle: 60, orb: 4.5 },
    { name: 'square', angle: 90, orb: 7 }, { name: 'trine', angle: 120, orb: 7 }, { name: 'opposition', angle: 180, orb: 8 }];
  function findAspect(a, b, orbScale) {
    let d = Math.abs(norm(a - b)); if (d > 180) d = 360 - d;
    for (const x of ASPECTS) { const o = Math.abs(d - x.angle); if (o <= x.orb * orbScale) return { type: x.name, orb: o, angle: x.angle, maxOrb: x.orb * orbScale }; }
    return null;
  }

  /* ---------- natal ---------- */
  function natal(date, lat, lon, timeKnown) {
    const names = PLANETS.concat(['North Node']);
    const bodies = names.map(n => {
      const l = bodyLon(n, date), sp = speed(n, date);
      return { name: n, lon: l, ...fmtDeg(l), retrograde: n !== 'North Node' && sp < 0, speed: sp };
    });
    const nn = bodies.find(b => b.name === 'North Node');
    bodies.push({ name: 'South Node', lon: norm(nn.lon + 180), ...fmtDeg(nn.lon + 180), retrograde: false });
    let ang = null, houses = null;
    if (timeKnown) {
      ang = angles(date, lat, lon);
      const ascSign = signOf(ang.asc);
      houses = Array.from({ length: 12 }, (_, i) => ({ house: i + 1, sign: SIGNS[(ascSign + i) % 12], ruler: RULER[(ascSign + i) % 12] }));
      for (const b of bodies) b.house = ((signOf(b.lon) - ascSign + 12) % 12) + 1;
      ang = { asc: { lon: ang.asc, ...fmtDeg(ang.asc) }, mc: { lon: ang.mc, ...fmtDeg(ang.mc), house: ((signOf(ang.mc) - ascSign + 12) % 12) + 1 } };
    }
    const pts = bodies.filter(b => b.name !== 'South Node' && (timeKnown || b.name !== 'Moon'));
    if (ang) pts.push({ name: 'Ascendant', lon: ang.asc.lon }, { name: 'Midheaven', lon: ang.mc.lon });
    const aspects = [];
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const p = pts[i], q = pts[j];
      if ((p.name === 'Ascendant' && q.name === 'Midheaven')) continue;
      const lum = /Sun|Moon/.test(p.name + q.name) ? 1.15 : 1;
      const minor = /Node|Ascendant|Midheaven/.test(p.name + q.name) ? 0.6 : 1;
      const a = findAspect(p.lon, q.lon, lum * minor);
      if (a) aspects.push({ a: p.name, b: q.name, ...a });
    }
    aspects.sort((x, y) => x.orb - y.orb);
    return { bodies, angles: ang, houses, aspects };
  }

  /* ---------- Human Design ---------- */
  const GATE_ORDER = [41,19,13,49,30,55,37,63,22,36,25,17,21,51,42,3,27,24,2,23,8,20,16,35,45,12,15,52,39,53,62,56,31,33,7,4,29,59,40,64,47,6,46,18,48,57,32,50,28,44,1,43,14,34,9,5,26,11,10,58,38,54,61,60];
  const GATE_START = 302; // Gate 41 begins at 2°00' Aquarius
  const CENTER_GATES = {
    Head: [64,61,63], Ajna: [47,24,4,17,43,11], Throat: [62,23,56,35,12,45,33,8,31,20,16],
    G: [7,1,13,25,46,2,15,10], Heart: [21,40,26,51], Spleen: [48,57,44,50,32,28,18],
    Sacral: [5,14,29,59,9,3,42,27,34], 'Solar Plexus': [6,37,22,36,30,55,49], Root: [58,38,54,53,60,52,19,39,41] };
  const GATE_CENTER = {}; for (const c in CENTER_GATES) for (const g of CENTER_GATES[c]) GATE_CENTER[g] = c;
  const CHANNELS = [[1,8],[2,14],[3,60],[4,63],[5,15],[6,59],[7,31],[9,52],[10,20],[10,34],[10,57],[11,56],[12,22],[13,33],[16,48],[17,62],[18,58],[19,49],[20,34],[20,57],[21,45],[23,43],[24,61],[25,51],[26,44],[27,50],[28,38],[29,46],[30,41],[32,54],[34,57],[35,36],[37,40],[39,55],[42,53],[47,64]];
  const CHANNEL_NAMES = {'1-8':'Inspiration','2-14':'The Beat','3-60':'Mutation','4-63':'Logic','5-15':'Rhythm','6-59':'Mating','7-31':'The Alpha','9-52':'Concentration','10-20':'Awakening','10-34':'Exploration','10-57':'Perfected Form','11-56':'Curiosity','12-22':'Openness','13-33':'The Prodigal','16-48':'The Wavelength','17-62':'Acceptance','18-58':'Judgment','19-49':'Synthesis','20-34':'Charisma','20-57':'The Brainwave','21-45':'Money','23-43':'Structuring','24-61':'Awareness','25-51':'Initiation','26-44':'Surrender','27-50':'Preservation','28-38':'Struggle','29-46':'Discovery','30-41':'Recognition','32-54':'Transformation','34-57':'Power','35-36':'Transitoriness','37-40':'Community','39-55':'Emoting','42-53':'Maturation','47-64':'Abstraction'};
  const GATE_NAMES = {1:'Self-Expression',2:'Direction of the Self',3:'Ordering',4:'Formulization',5:'Fixed Rhythms',6:'Friction',7:'The Role of the Self',8:'Contribution',9:'Focus',10:'Behavior of the Self',11:'Ideas',12:'Caution',13:'The Listener',14:'Power Skills',15:'Extremes',16:'Skills',17:'Opinions',18:'Correction',19:'Wanting',20:'The Now',21:'The Hunter/Huntress',22:'Openness',23:'Assimilation',24:'Rationalization',25:'The Spirit of the Self',26:'The Egoist',27:'Caring',28:'The Game Player',29:'Perseverance',30:'Feelings',31:'Influence',32:'Continuity',33:'Privacy',34:'Power',35:'Change',36:'Crisis',37:'Friendship',38:'The Fighter',39:'Provocation',40:'Aloneness',41:'Contraction',42:'Growth',43:'Insight',44:'Alertness',45:'The Gatherer',46:'Determination of the Self',47:'Realizing',48:'Depth',49:'Principles',50:'Values',51:'Shock',52:'Stillness',53:'Beginnings',54:'Ambition',55:'Spirit',56:'Stimulation',57:'Intuitive Clarity',58:'Vitality',59:'Sexuality',60:'Acceptance',61:'Mystery',62:'Details',63:'Doubt',64:'Confusion'};
  const MOTORS = ['Sacral', 'Solar Plexus', 'Heart', 'Root'];
  const HD_BODIES = ['Sun','Earth','Moon','North Node','South Node','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'];

  function gateLine(lon) {
    const off = norm(lon - GATE_START), idx = Math.floor(off / 5.625);
    const line = Math.floor((off - idx * 5.625) / 0.9375) + 1;
    return { gate: GATE_ORDER[idx], line };
  }
  function activations(date) {
    const sun = bodyLon('Sun', date), nn = bodyLon('North Node', date);
    const lons = { Sun: sun, Earth: norm(sun + 180), 'North Node': nn, 'South Node': norm(nn + 180) };
    for (const p of ['Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto']) lons[p] = bodyLon(p, date);
    return HD_BODIES.map(b => ({ body: b, lon: lons[b], ...gateLine(lons[b]) }));
  }
  // Design moment: when the Sun was 88° of longitude earlier than at birth.
  function designDate(birth) {
    const target = norm(bodyLon('Sun', birth) - 88);
    let t = new Date(birth.getTime() - 89 * 86400000);
    for (let i = 0; i < 30; i++) {
      let d = target - bodyLon('Sun', t); if (d > 180) d -= 360; if (d < -180) d += 360;
      if (Math.abs(d) < 1e-7) break;
      t = new Date(t.getTime() + (d / 0.9856) * 86400000);
    }
    return t;
  }
  function humanDesign(birth) {
    const dd = designDate(birth);
    const personality = activations(birth), design = activations(dd);
    const gates = new Set(personality.concat(design).map(a => a.gate));
    const channels = CHANNELS.filter(([a, b]) => gates.has(a) && gates.has(b)).map(([a, b]) => ({
      gates: [a, b], key: `${a}-${b}`, name: CHANNEL_NAMES[`${a}-${b}`], centers: [GATE_CENTER[a], GATE_CENTER[b]] }));
    const defined = new Set(channels.flatMap(c => c.centers));
    const adj = {}; for (const c of Object.keys(CENTER_GATES)) adj[c] = new Set();
    for (const ch of channels) { adj[ch.centers[0]].add(ch.centers[1]); adj[ch.centers[1]].add(ch.centers[0]); }
    const reach = (from, to) => { const seen = new Set([from]), q = [from]; while (q.length) { const c = q.shift(); if (c === to) return true; for (const n of adj[c]) if (!seen.has(n)) { seen.add(n); q.push(n); } } return false; };
    const motorToThroat = MOTORS.some(m => defined.has(m) && reach(m, 'Throat'));
    const sacral = defined.has('Sacral');
    let type;
    if (!defined.size) type = 'Reflector';
    else if (sacral) type = motorToThroat ? 'Manifesting Generator' : 'Generator';
    else type = motorToThroat ? 'Manifestor' : 'Projector';
    const strategy = { Generator: 'To respond', 'Manifesting Generator': 'To respond, then inform', Manifestor: 'To inform', Projector: 'Wait for the invitation', Reflector: 'Wait a lunar cycle' }[type];
    const signature = { Generator: 'Satisfaction', 'Manifesting Generator': 'Satisfaction', Manifestor: 'Peace', Projector: 'Success', Reflector: 'Surprise' }[type];
    const notSelf = { Generator: 'Frustration', 'Manifesting Generator': 'Frustration', Manifestor: 'Anger', Projector: 'Bitterness', Reflector: 'Disappointment' }[type];
    let authority;
    if (type === 'Reflector') authority = 'Lunar';
    else if (defined.has('Solar Plexus')) authority = 'Emotional';
    else if (sacral) authority = 'Sacral';
    else if (defined.has('Spleen')) authority = 'Splenic';
    else if (defined.has('Heart')) authority = adj.Heart.has('Throat') ? 'Ego Manifested' : 'Ego Projected';
    else if (defined.has('G') && adj.G.has('Throat')) authority = 'Self-Projected';
    else authority = 'Mental (Environmental)';
    // definition: connected groups of defined centers
    const seen = new Set(); let groups = 0;
    for (const c of defined) if (!seen.has(c)) { groups++; const q = [c]; seen.add(c); while (q.length) { const x = q.shift(); for (const n of adj[x]) if (!seen.has(n)) { seen.add(n); q.push(n); } } }
    const definition = ['No definition', 'Single definition', 'Split definition', 'Triple split', 'Quadruple split'][groups] || `${groups} splits`;
    const pSun = personality[0], dSun = design[0], profile = `${pSun.line}/${dSun.line}`;
    const angle = ['4/1'].includes(profile) ? 'Juxtaposition' : ['5/1','5/2','6/2','6/3'].includes(profile) ? 'Left Angle' : 'Right Angle';
    const cross = { angle, gates: [personality[0].gate, personality[1].gate, design[0].gate, design[1].gate],
      text: `${angle} Cross (${personality[0].gate}/${personality[1].gate} | ${design[0].gate}/${design[1].gate})` };
    const centers = Object.keys(CENTER_GATES).map(c => ({ name: c, defined: defined.has(c) }));
    return { designDate: dd, personality, design, channels, centers, type, strategy, authority, signature, notSelf, profile, definition, cross,
      gates: [...gates].sort((a, b) => a - b) };
  }

  /* ---------- profections ---------- */
  function profection(birthParts, ascLon, today) {
    const [y, m, d] = birthParts; const t = today || new Date();
    let age = t.getFullYear() - y; if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) age--;
    const house = (age % 12) + 1, si = (signOf(ascLon) + age) % 12;
    const start = new Date(y + age, m - 1, d), end = new Date(y + age + 1, m - 1, d);
    return { age, house, sign: SIGNS[si], timeLord: RULER[si], start, end };
  }

  /* ---------- transits ---------- */
  function transits(natalChart, now) {
    const at = now || new Date();
    const sky = PLANETS.concat(['North Node']).map(n => { const l = bodyLon(n, at); return { name: n, lon: l, ...fmtDeg(l), retrograde: n !== 'North Node' && speed(n, at) < 0 }; });
    const ascSign = natalChart.angles ? signOf(natalChart.angles.asc.lon) : null;
    if (ascSign !== null) for (const s of sky) s.natalHouse = ((signOf(s.lon) - ascSign + 12) % 12) + 1;
    const targets = natalChart.bodies.filter(b => b.name !== 'South Node').map(b => ({ name: b.name, lon: b.lon }));
    if (natalChart.angles) targets.push({ name: 'Ascendant', lon: natalChart.angles.asc.lon }, { name: 'Midheaven', lon: natalChart.angles.mc.lon });
    const hits = [];
    for (const s of sky) {
      if (s.name === 'Moon') continue; // the Moon moves too fast to be a "season"
      const orb = TRANSIT_ORB[s.name]; // same orb for every aspect type, so the dates mean the same thing everywhere
      for (const t of targets) {
        let d = Math.abs(norm(s.lon - t.lon)); if (d > 180) d = 360 - d;
        for (const x of ASPECTS) { const o = Math.abs(d - x.angle); if (o <= orb) hits.push({ transit: s.name, natal: t.name, type: x.name, orb: o, maxOrb: orb, ...transitWindow(s.name, t.lon, x.angle, orb, at) }); }
      }
    }
    hits.sort((x, y) => x.orb - y.orb);
    return { at, sky, aspects: hits };
  }

  // When a transit is in orb: start, end and the exact hits (retrogrades can make several).
  const TRANSIT_ORB = { Sun: 1, Mercury: 1, Venus: 1, Mars: 1.5, Jupiter: 2, Saturn: 2, Uranus: 1.5, Neptune: 1.5, Pluto: 1.5, 'North Node': 1 };
  const SEARCH_DAYS = { Sun: 40, Mercury: 120, Venus: 160, Mars: 240, Jupiter: 500, Saturn: 700, Uranus: 1300, Neptune: 1800, Pluto: 2400, 'North Node': 400 };
  function transitWindow(name, natalLon, angle, maxOrb, at) {
    const day = 86400000, t0 = at.getTime(), lim = SEARCH_DAYS[name] || 400;
    const dev = ms => { let d = Math.abs(norm(bodyLon(name, new Date(ms)) - natalLon)); if (d > 180) d = 360 - d; return Math.abs(d - angle); };
    const edge = (inMs, outMs) => { for (let i = 0; i < 30; i++) { const m = (inMs + outMs) / 2; if (dev(m) <= maxOrb) inMs = m; else outMs = m; } return inMs; };
    let a = t0, startOpen = false; while (true) { const n = a - day; if (t0 - n > lim * day) { startOpen = true; break; } if (dev(n) > maxOrb) { a = edge(a, n); break; } a = n; }
    let b = t0, endOpen = false; while (true) { const n = b + day; if (n - t0 > lim * day) { endOpen = true; break; } if (dev(n) > maxOrb) { b = edge(b, n); break; } b = n; }
    const exacts = []; const step = day; let best = null;
    let prev = dev(a), cur = dev(a + step);
    for (let m = a + step; m + step <= b + step; m += step) {
      const next = dev(Math.min(m + step, b));
      if (cur <= prev && cur <= next) { // refine the minimum
        let lo = m - step, hi = Math.min(m + step, b);
        for (let i = 0; i < 40; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (dev(m1) < dev(m2)) hi = m2; else lo = m1; }
        const tm = (lo + hi) / 2; if (!best || dev(tm) < best.orb) best = { at: tm, orb: dev(tm) }; if (dev(tm) < Math.min(0.05, maxOrb / 4) && !exacts.some(e => Math.abs(e - tm) < 2 * day)) exacts.push(tm);
      }
      prev = cur; cur = next;
    }
    return { start: new Date(a), end: new Date(b), startOpen, endOpen, exacts: exacts.map(x => new Date(x)), closest: !exacts.length && best ? { at: new Date(best.at), orb: best.orb } : null };
  }

  /* ---------- whole reading ---------- */
  // input: { first, last, date:'YYYY-MM-DD', time:'HH:MM'|null, place:{name,lat,lon,tz} }
  function compute(input, now) {
    const [y, m, d] = input.date.split('-').map(Number);
    const timeKnown = !!input.time;
    const [h, mi] = timeKnown ? input.time.split(':').map(Number) : [12, 0];
    const { date, offsetMinutes } = localToUtc(y, m, d, h, mi, input.place.tz);
    const chart = natal(date, input.place.lat, input.place.lon, timeKnown);
    const hd = humanDesign(date);
    const out = { version: ENGINE_VERSION, input, utc: date, offsetMinutes, timeKnown, chart, hd, transits: transits(chart, now) };
    if (timeKnown) out.profection = profection([y, m, d], chart.angles.asc.lon, now);
    else {
      // Without a time, report which Human Design and Moon facts hold all day long.
      const samples = [];
      for (let hh = 0; hh <= 24; hh += 2) samples.push(localToUtc(y, m, d, Math.min(hh, 23), hh === 24 ? 59 : 0, input.place.tz).date);
      const hds = samples.map(humanDesign);
      const same = k => hds.every(x => JSON.stringify(x[k]) === JSON.stringify(hds[0][k]));
      out.hdStable = { type: same('type'), authority: same('authority'), profile: same('profile'), channels: same('channels'), centers: same('centers'), cross: same('cross') };
      const moonSigns = new Set(samples.map(s => fmtDeg(bodyLon('Moon', s)).sign));
      out.moonSignStable = moonSigns.size === 1; out.moonSigns = [...moonSigns];
    }
    return out;
  }

  return { ENGINE_VERSION, SIGNS, RULER, PLANETS, GATE_NAMES, CHANNEL_NAMES, CENTER_GATES, GATE_CENTER, CHANNELS,
    tzOffsetMinutes, localToUtc, transitWindow, bodyLon, angles, trueNode, natal, humanDesign, designDate, gateLine, profection, transits, compute, fmtDeg, norm };
});
