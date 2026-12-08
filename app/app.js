{
'use strict';
const NUMO = window.Numerology, E = window.Engine, K = window.Compose, T = window.Readings, M = window.Meanings, S = window.Store;
const CFG = window.SITE_CONFIG || {}, READER = CFG.readerName || 'Felicia';
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GLYPH = { Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇', 'North Node': '☊', 'South Node': '☋', Earth: '⊕' };
const SIGN_GLYPH = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
const g = n => GLYPH[n] ? `<span class="sym">${GLYPH[n]}︎</span>` : "";
const ord = K.ord;
const regionName = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); return c => d.of(c) || c; } catch { return c => c; } })();
const fmtDate = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const fmtShort = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
const fmtBirth = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const fmtTime12 = t => { if (!t) return 'time unknown'; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const listDates = ds => ds.length < 3 ? ds.join(' and ') : ds.slice(0, -1).join(', ') + ' and ' + ds[ds.length - 1];
function span(a) {
  const now = Date.now(), peaks = a.exacts.length ? a.exacts : a.closest ? [a.closest.at] : [];
  const range = `${a.startOpen ? 'before ' : ''}${fmtShort(a.start)} – ${a.endOpen ? 'after ' : ''}${fmtShort(a.end)}`;
  const peak = a.exacts.length ? `exact ${listDates(a.exacts.map(fmtShort))}` : a.closest ? `closest ${fmtShort(a.closest.at)}` : '';
  const fut = peaks.filter(p => p.getTime() > now).length, phase = fut === peaks.length ? 'building' : fut ? 'between peaks' : 'fading';
  return { range, peak, phase, from: `${a.startOpen ? 'before ' : ''}${fmtShort(a.start)}`, to: `${a.endOpen ? 'after ' : ''}${fmtShort(a.end)}` };
}
const spanLine = a => { const x = span(a); return `<span class="when">${x.range}${x.peak ? ` · ${x.peak}` : ''} <span class="tag">${x.phase}</span></span>`; };
/* people read on this phone (stage 1 key kept so earlier entries still load) */
const recent = {
  get() { try { return JSON.parse(localStorage.getItem('felicia.people.v1')) || []; } catch { return []; } },
  add(p) { try { const all = recent.get().filter(x => x.id !== p.id); all.unshift(p); localStorage.setItem('felicia.people.v1', JSON.stringify(all.slice(0, 30))); } catch {} },
  drop(id) { try { localStorage.setItem('felicia.people.v1', JSON.stringify(recent.get().filter(x => x.id !== id && x.savedId !== id))); } catch {} }
};
const summaryOf = R => ({ sun: R.chart.bodies[0].sign, moon: R.timeKnown || R.moonSignStable ? R.chart.bodies[1].sign : null, rising: R.timeKnown ? R.chart.angles.asc.sign : null, type: R.hd.type, profile: R.hd.profile });
const computeFor = p => E.compute({ first: p.first, last: p.last, date: p.date, time: p.time, place: p.place });
function toast(msg) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.className = 'on'; clearTimeout(toast.h); toast.h = setTimeout(() => t.className = '', 2600); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); return true; } catch { toast('Couldn’t copy. Press and hold to select instead.'); return false; } }
function go(hash) { if (location.hash === hash || (!hash && !location.hash)) route(); else location.hash = hash; }

/* ---------- intake ---------- */
let state = { step: 0, first: '', last: '', date: '', time: '', timeKnown: true, place: null, forStaff: false, consent: true };
const STEPS = ['welcome', 'name', 'birthday', 'time', 'place'];
let staff = null; // {email, role} once Felicia is logged in

function frame(inner, step) {
  const dots = step > 0 ? STEPS.slice(1).map((_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('') : '';
  app.innerHTML = `<div class="top"><button class="back" id="back" aria-label="Back" ${step > 0 || state.forStaff || state.editMine ? '' : 'hidden'}>←</button><div class="dots">${dots}</div></div>
    <section class="screen">${inner}</section>`;
  const b = $('#back'); if (b) b.onclick = () => { if (state.step <= 1 && state.editMine) { const f = state.editMine; state = { ...state, editMine: null, step: 0 }; showReading(f.person, f.c); return; } if (state.step <= 1 && state.forStaff) { if (state.editId) { state = { ...state, editId: null }; route(); return; } go('#felicia'); return; } state.step = Math.max(0, state.step - 1); render(); };
}

const bowl = `<svg class="bowl" viewBox="0 0 200 200" aria-hidden="true">
  <defs><radialGradient id="glaze" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="var(--oat)"/><stop offset="1" stop-color="var(--clay)"/></radialGradient></defs>
  <path d="M100 18c44 1 81 35 82 80 1 47-35 84-82 85-46 1-83-36-83-83 0-46 37-83 83-82z" fill="url(#glaze)"/>
  <path d="M100 40c33 1 60 27 60 60s-27 60-61 60c-32 0-59-27-59-60 0-34 27-61 60-60z" fill="none" stroke="var(--ink)" stroke-width="1.3" opacity=".55" stroke-dasharray="2 5"/>
  <circle cx="100" cy="100" r="14" fill="var(--terra)" opacity=".9"/>
  ${[0,1,2,3,4,5,6,7,8,9,10,11].map(i => { const a = i * 30 * Math.PI / 180; return `<circle cx="${(100 + 47 * Math.cos(a)).toFixed(1)}" cy="${(100 + 47 * Math.sin(a)).toFixed(1)}" r="${i % 3 ? 2 : 3.4}" fill="var(--ink)" opacity=".7"/>`; }).join('')}
</svg>`;

function render() {
  const s = STEPS[state.step];
  if (s === 'welcome') {
    const people = recent.get();
    frame(`<div class="q">${bowl}<h1>Let’s read your blueprint.</h1>
      <p class="muted">Four quick questions, then your chart.</p>
      <div class="row"><button class="btn wide" id="go">Begin</button></div>
      ${people.length ? `<div class="recent"><p class="small muted">Recent on this phone</p>${people.slice(0, 6).map((p, i) => `<button data-i="${i}"><span class="serif">${esc(p.first)} ${esc(p.last)}</span> <span class="small muted">· ${esc(fmtBirth(p.date))}</span></button>`).join('')}</div>` : ''}
      <p class="foot"><a href="#felicia" class="linkish">${esc(READER)}’s login</a></p></div>`, 0);
    $('#go').onclick = () => { state = { step: 1, first: '', last: '', date: '', time: '', timeKnown: true, place: null, forStaff: false, consent: true, dpart: null }; render(); };
    app.querySelectorAll('.recent button').forEach(b => b.onclick = () => { const p = people[+b.dataset.i]; showReading(p, { mode: 'visitor', savedId: p.savedId || null }); });
    return;
  }
  if (s === 'name') {
    frame(`<div class="q"><h1>${state.editId ? 'Edit details' : state.editMine ? 'Edit your details' : state.forStaff ? 'Who are we reading?' : 'What’s your name?'}</h1>
      <form id="f"><label class="lab" for="first">First name</label><input class="field" id="first" autocomplete="${state.forStaff ? 'off' : 'given-name'}" autocapitalize="words" value="${esc(state.first)}">
      <label class="lab" for="last">Last name</label><input class="field" id="last" autocomplete="${state.forStaff ? 'off' : 'family-name'}" autocapitalize="words" value="${esc(state.last)}">
      <div class="bnbox"><label class="lab" for="bn">Full birth name</label><p class="hint bnhint">For this one, use the name exactly as it’s written on ${state.forStaff ? 'their' : 'your'} birth certificate, middle names included. It’s used for numerology.</p>
      <input class="field small-field" id="bn" autocomplete="off" autocapitalize="words" placeholder="First Middle Last" value="${esc(state.birthName || '')}" ${state.sameName ? 'disabled' : ''}>
      <label class="check"><input type="checkbox" id="same" ${state.sameName ? 'checked' : ''}> Same as above</label></div>
      <div class="err" id="err"></div><div class="row"><button class="btn wide">Next</button></div></form></div>`, 1);
    $('#first').focus();
    $('#same').onchange = e => { const bn = $('#bn'); bn.disabled = e.target.checked; if (e.target.checked) bn.value = ''; else bn.focus(); };
    $('#f').onsubmit = e => { e.preventDefault(); state.first = $('#first').value.trim().slice(0, 80); state.last = $('#last').value.trim().slice(0, 80); state.sameName = $('#same').checked; state.birthName = state.sameName ? '' : $('#bn').value.trim().replace(/\s+/g, ' ').slice(0, 200);
      if (!state.first) { $('#err').textContent = 'A first name is all we need to begin.'; return; } state.step++; render(); };
    return;
  }
  if (s === 'birthday') {
    const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    let [y, m, d] = state.date ? state.date.split('-').map(Number) : [null, null, null];
    let part = state.dpart || (y ? 'day' : 'year');
    const thisYear = new Date().getFullYear(); let drawn = false;
    const draw = () => {
      const crumbs = `<div class="crumbs">${[['year', y ?? 'Year'], ['month', m ? MONTHS[m - 1] : 'Month'], ['day', d ?? 'Day']].map(([k, v]) =>
        `<button type="button" data-part="${k}" aria-pressed="${part === k}" ${k === 'month' && !y || k === 'day' && !m ? 'disabled' : ''}>${v}</button>`).join('')}</div>`;
      let grid = '';
      if (part === 'year') grid = `<p class="lab">Choose the year</p><div class="pick years4" id="grid">${Array.from({ length: thisYear - 1899 }, (_, i) => thisYear - i).map(v => `<button type="button" data-v="${v}" aria-pressed="${v === y}">${v}</button>`).join('')}</div>`;
      if (part === 'month') grid = `<p class="lab">Choose the month</p><div class="pick months3" id="grid">${MONTHS.map((v, i) => `<button type="button" data-v="${i + 1}" aria-pressed="${i + 1 === m}">${v.slice(0, 3)}</button>`).join('')}</div>`;
      if (part === 'day') { const n = new Date(y, m, 0).getDate(), lead = new Date(y, m - 1, 1).getDay();
        grid = `<p class="lab">Choose the day</p><div class="pick days7" id="grid">${['S','M','T','W','T','F','S'].map(w => `<span class="wd">${w}</span>`).join('')}${'<span></span>'.repeat(lead)}${Array.from({ length: n }, (_, i) => i + 1).map(v => `<button type="button" data-v="${v}" aria-pressed="${v === d}">${v}</button>`).join('')}</div>`; }
      frame(`<div class="q"><h1>When ${state.forStaff ? `was ${esc(state.first)}` : 'were you'} born?</h1>${crumbs}${grid}
        <div class="err" id="err"></div><div class="row"><button class="btn wide" id="next" ${y && m && d ? '' : 'disabled'}>Next</button></div></div>`, 2);
      if (drawn) $('.screen').style.animation = 'none'; drawn = true;
      app.querySelectorAll('.crumbs button').forEach(b => b.onclick = () => { part = b.dataset.part; draw(); });
      app.querySelectorAll('#grid button').forEach(b => b.onclick = () => {
        const v = +b.dataset.v;
        if (part === 'year') { y = v; if (m && d > new Date(y, m, 0).getDate()) d = null; part = m ? 'day' : 'month'; }
        else if (part === 'month') { m = v; if (d && d > new Date(y, m, 0).getDate()) d = null; part = 'day'; }
        else { d = v; state.date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; state.dpart = 'day'; state.step++; render(); return; }
        draw();
      });
      if (part === 'year') { const sel = app.querySelector('#grid [aria-pressed=true]') || app.querySelector(`#grid [data-v="${Math.min(thisYear, 1990)}"]`); if (sel) { const g_ = $('#grid'); g_.scrollTop = sel.offsetTop - g_.clientHeight / 2 + sel.offsetHeight / 2; } }
      $('#next').onclick = () => { if (!(y && m && d)) return; state.date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; state.dpart = 'day'; state.step++; render(); };
    };
    draw();
    return;
  }
  if (s === 'time') {
    const [h24, m0] = state.time ? state.time.split(':').map(Number) : [null, null];
    let ap = h24 === null ? '' : h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 === null ? '' : String(h24 % 12 || 12), mm0 = m0 === null ? '' : String(m0).padStart(2, '0');
    frame(`<div class="q"><h1>What time ${state.forStaff ? `was ${esc(state.first)}` : 'were you'} born?</h1>
      <p class="muted">A birth certificate or a parent may know. Even a rough time helps.</p>
      <form id="f" novalidate><label class="lab" for="hh">Birth time, local to where ${state.forStaff ? 'they were' : 'you were'} born</label>
      <div class="tp"><input class="tin" id="hh" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="hh" aria-label="Hour" autocomplete="off" value="${h12}">
      <span class="colon">:</span><input class="tin" id="mm" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="mm" aria-label="Minute" autocomplete="off" value="${mm0}">
      <div class="ampm" role="group" aria-label="AM or PM">${['AM', 'PM'].map(x => `<button type="button" data-ap="${x}" aria-pressed="${ap === x}">${x}</button>`).join('')}</div></div>
      <div class="err" id="err"></div>
      <div class="row"><button class="btn wide">Next</button><button type="button" class="btn ghost wide" id="nt">Time unknown</button></div></form>
      <p class="hint">Without a time we’ll skip the rising sign, houses and yearly theme, and mark which Human Design details could change.</p></div>`, 3);
    const hh = $('#hh'), mi = $('#mm');
    if (!h12) hh.focus();
    hh.oninput = () => { hh.value = hh.value.replace(/\D/g, '').slice(0, 2); if (hh.value.length === 2 || (hh.value.length === 1 && +hh.value > 1)) mi.focus(); };
    mi.oninput = () => { mi.value = mi.value.replace(/\D/g, '').slice(0, 2); if (mi.value.length === 2) mi.blur(); };
    mi.onkeydown = e => { if (e.key === 'Backspace' && !mi.value) hh.focus(); };
    app.querySelectorAll('.ampm button').forEach(b => b.onclick = () => { ap = b.dataset.ap; app.querySelectorAll('.ampm button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    $('#f').onsubmit = e => { e.preventDefault(); const h = +hh.value, m = mi.value === '' ? NaN : +mi.value;
      if (!hh.value || h < 1 || h > 12) { $('#err').textContent = 'Type an hour from 1 to 12, or tap “Time unknown”.'; hh.focus(); return; }
      if (isNaN(m) || m > 59) { $('#err').textContent = 'Type the minutes, 00 to 59. If you only know the hour, use 00.'; mi.focus(); return; }
      if (!ap) { $('#err').textContent = 'Choose AM or PM.'; return; }
      const h24n = (h % 12) + (ap === 'PM' ? 12 : 0);
      state.time = `${String(h24n).padStart(2, '0')}:${String(m).padStart(2, '0')}`; state.timeKnown = true; state.step++; render(); };
    $('#nt').onclick = () => { state.time = ''; state.timeKnown = false; state.step++; render(); };
    return;
  }
  if (s === 'place') {
    const consent = state.editMine ? '' : state.forStaff ? `<p class="hint">Saved to your readings.</p>` :
      `<div class="consent"><p>${esc(READER)} does these readings, so your name and birth details are saved privately for her to read with you. They’re never public, and you can delete them anytime.</p>
       <label class="check"><input type="checkbox" id="nosave" ${state.consent ? '' : 'checked'}> Don’t save my details</label></div>`;
    frame(`<div class="q"><h1>Where ${state.forStaff ? `was ${esc(state.first)}` : 'were you'} born?</h1>
      <label class="lab" for="p">Town or city</label><input class="field" id="p" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Start typing…" value="${esc(state.place ? state.place.name : '')}">
      <ul class="sugs" id="sugs" role="listbox"></ul><div id="chosen"></div>
      <p class="hint">Small town missing? Pick the nearest larger one. A few miles makes no real difference.</p>
      <div class="err" id="err"></div><div class="row"><button class="btn wide" id="go" ${state.place ? '' : 'disabled'}>${state.editId || state.editMine ? 'Save changes' : state.forStaff ? 'See the reading' : 'See my reading'}</button></div>${consent}</div>`, 4);
    const inp = $('#p'); inp.focus();
    const ns = $('#nosave'); if (ns) ns.onchange = () => { state.consent = !ns.checked; };
    const showChosen = () => { $('#chosen').innerHTML = state.place ? `<div class="chosen">${esc(state.place.label)}<br><span class="muted small">${state.place.lat.toFixed(2)}°, ${state.place.lon.toFixed(2)}° · ${esc(state.place.tz)}</span></div>` : ''; $('#go').disabled = !state.place; };
    showChosen();
    let seq = 0;
    inp.oninput = async () => {
      state.place = null; showChosen(); const my = ++seq;
      const res = await Cities.search(inp.value);
      if (my !== seq) return;
      $('#sugs').innerHTML = res.map((c, i) => `<li><button data-i="${i}" role="option">${esc(c.name)}<small>${esc(c.region)}</small></button></li>`).join('');
      app.querySelectorAll('#sugs button').forEach(b => b.onclick = () => { const c = res[+b.dataset.i];
        state.place = { name: c.name, label: `${c.name}, ${c.region}`, country: c.country, lat: c.lat, lon: c.lon, tz: c.tz };
        inp.value = state.place.label; $('#sugs').innerHTML = ''; showChosen(); $('#go').focus(); });
    };
    $('#go').onclick = () => finishIntake();
  }
}

async function finishIntake() {
  if (!state.place) return;
  const person = { id: `${state.first}|${state.last}|${state.date}|${state.time}|${state.place.label}`.toLowerCase(), first: state.first, last: state.last, birthName: state.birthName || null,
    date: state.date, time: state.timeKnown ? state.time : null, place: state.place, createdAt: new Date().toISOString() };
  let R; try { R = computeFor(person); } catch (e) { $('#err').textContent = e.message; return; }
  person.summary = summaryOf(R); person.engineVersion = R.version;
  const btn = $('#go'); btn.disabled = true; btn.textContent = 'Reading the sky…';
  if (state.editId) {
    const id = state.editId;
    try { const was = (people || []).find(x => x.id === id); await S.update(id, person, !!(was && was.birthName) || !!state.hadBN);
      if (people) people = people.map(x => x.id === id ? { ...x, ...person, id, createdAt: x.createdAt, source: x.source } : x);
      state = { ...state, editId: null }; toast('Changes saved'); if (location.hash === '#p-' + id) route(); else go('#p-' + id); }
    catch (e) { btn.disabled = false; btn.textContent = 'Try again'; $('#err').textContent = `Couldn’t save: ${e.message}`; }
    return;
  }
  if (state.forStaff) {
    try { const id = await S.add(person); go('#p-' + id); }
    catch (e) { btn.disabled = false; btn.textContent = 'Try again'; $('#err').textContent = `Couldn’t save: ${e.message}`; }
    return;
  }
  if (state.editMine) {
    const f = state.editMine, savedId = f.c.savedId; person.id = f.person.id; person.createdAt = f.person.createdAt || person.createdAt;
    if (savedId && S.mineToken(savedId)) {
      try { await S.updateMine(savedId, person); }
      catch (e) { btn.disabled = false; btn.textContent = 'Try again'; $('#err').textContent = `Couldn’t save: ${e.message}`; return; }
    }
    state = { ...state, editMine: null, step: 0 }; recent.add({ ...person, savedId }); toast('Changes saved');
    showReading(person, { ...f.c, savedId, saveErr: null }); return;
  }
  let savedId = null, saveErr = null;
  if (state.consent) { try { savedId = await S.submit(person); } catch (e) { saveErr = e.message; } }
  recent.add({ ...person, savedId });
  showReading(person, { mode: 'visitor', savedId, saveErr, consent: state.consent });
}

/* ---------- city search (letter buckets, loaded on demand) ---------- */
/* ---------- city search (letter buckets, loaded on demand) ---------- */
const Cities = {
  zones: null, buckets: {},
  key: s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(),
  async load(b) {
    if (!this.zones) this.zones = await (await fetch('cities/zones.json')).json();
    if (!this.buckets[b]) this.buckets[b] = fetch(`cities/${b}.json`).then(r => r.json()).then(rows => rows.map(r => ({ r, k: this.key(r[0]) })));
    return this.buckets[b];
  },
  async search(q) {
    const [cityPart, ...rest] = q.split(','); const k = this.key(cityPart), cq = this.key(rest.join(' '));
    if (k.length < 2) return [];
    const b = /[a-z]/.test(k[0]) ? k[0] : '_';
    let rows; try { rows = await this.load(b); } catch { return []; }
    const out = [];
    for (const { r, k: rk } of rows) {
      if (!rk.startsWith(k)) continue;
      const country = regionName(r[1]);
      if (cq && !this.key(country).startsWith(cq) && !this.key(r[2]).startsWith(cq)) continue;
      out.push({ name: r[0], country: r[1], region: (r[2] ? r[2] + ', ' : '') + country, lat: r[3], lon: r[4], tz: this.zones[r[5]] });
      if (out.length >= 8) break;
    }
    return out;
  }
};

/* ---------- reading ---------- */
let tab = 'chart', selAge = null, ctx = { mode: 'visitor' };
/* Shrink the three sign names together until the longest (Sagittarius, Capricorn) fits its box. */
function fitBig3() { const bs = [...app.querySelectorAll('.big3 b')]; let f = 20; bs.forEach(b => { b.style.fontSize = ''; });
  bs.forEach(b => { b.style.fontSize = f + 'px'; while (b.scrollWidth > b.clientWidth + 1 && f > 12) b.style.fontSize = (--f) + 'px'; }); bs.forEach(b => { b.style.fontSize = f + 'px'; }); }
window.addEventListener('resize', () => fitBig3());
function centerYear() { const st = app.querySelector('.years'), sel = st && st.querySelector('[aria-selected=true]'); if (sel) st.scrollLeft = sel.offsetLeft - st.clientWidth / 2 + sel.offsetWidth / 2; }
function profAt(R, age) {
  const [y, m, d] = R.input.date.split('-').map(Number), sg = R.chart.houses[age % 12];
  return { age, house: (age % 12) + 1, sign: sg.sign, timeLord: sg.ruler, start: new Date(y + age, m - 1, d), end: new Date(y + age + 1, m - 1, d) };
}
function showReading(person, c = { mode: 'visitor' }) {
  let R;
  try { R = computeFor(person); }
  catch (e) { app.innerHTML = `<div class="q"><h2>Something went wrong.</h2><p class="muted">${esc(e.message)}</p><button class="btn" id="home">Start over</button></div>`; $('#home').onclick = () => go(''); return; }
  window.__reading = R; window.__person = person; selAge = null; ctx = c; tab = 'chart';
  const C = R.chart, sun = C.bodies[0], moon = C.bodies[1];
  const off = R.offsetMinutes, offTxt = `UTC${off >= 0 ? '+' : '−'}${Math.floor(Math.abs(off) / 60)}${Math.abs(off) % 60 ? ':' + String(Math.abs(off) % 60).padStart(2, '0') : ''}`;
  const born = new Date(person.date + 'T12:00:00');
  const moonText = R.timeKnown || R.moonSignStable ? moon.sign : R.moonSigns.join(' or ');
  const backTo = c.mode === 'staff' ? '#felicia' : '';
  app.innerHTML = `<div class="top"><button class="back" id="home" aria-label="${c.mode === 'staff' ? 'Back to everyone' : 'Start over'}">←</button><div class="dots"></div>${c.mode === 'staff' ? `<span class="small muted toplabel">${esc(READER)}’s readings</span>` : ''}</div>
  <section class="screen">
    <div class="hero"><h1>${esc(person.first)} ${esc(person.last)}</h1>
    <p class="muted small">Born ${fmtDate(born)}${R.timeKnown ? ` at ${esc(fmtTime12(person.time))} (${offTxt})` : ', time unknown'} in ${esc(person.place.label)}${c.mode === 'visitor' ? ` · <button class="linkish" id="edtop">Edit</button>` : ''}</p></div>
    ${c.mode === 'staff' ? '<div id="staffbox"></div>' : ''}
    <div class="big3">
      <div data-info="body:Sun"><span>${g('Sun')} Sun</span><b>${sun.sign}</b></div>
      <div data-info="body:Moon"><span>${g('Moon')} Moon</span><b>${esc(moonText)}</b></div>
      <div ${R.timeKnown ? 'data-info="body:Ascendant"' : ''}><span>↑ Rising</span><b>${R.timeKnown ? C.angles.asc.sign : '—'}</b></div>
    </div>
    <p class="small muted" data-info="hd:type">Human Design: <b class="serif" style="color:var(--ink);font-weight:400">${R.hd.type}</b> · ${R.hd.profile} profile</p>
    <div class="tabs" role="tablist">${[['chart','Chart'],['design','Design'],['numbers','Numbers'],['year','This year'],['now','Sky now']].map(([k, l]) => `<button role="tab" data-t="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
    <div id="pane"></div>
    <div id="savebox"></div>
    <p class="foot">Tropical zodiac, whole sign houses, true node. Human Design uses the design moment 88° of solar arc before birth. Positions checked against the Swiss Ephemeris.</p>
  </section>`;
  $('#home').onclick = () => { if (location.hash && location.hash !== backTo) go(backTo); else { state.step = 0; route(); } window.scrollTo(0, 0); };
  const paint = () => { app.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab)); $('#pane').innerHTML = PANES[tab](R); centerYear(); };
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; paint(); });
  window.__paint = paint; paint(); window.scrollTo(0, 0);
  fitBig3(); if (document.fonts) document.fonts.ready.then(fitBig3);
  if (c.mode === 'staff') staffBox(person);
  if (c.mode === 'visitor') saveBox(person, c);
}

function saveBox(person, c) {
  const box = $('#savebox'); if (!box) return;
  const id = c.savedId;
  if (id && S.mineToken(id)) {
    box.innerHTML = `<div class="note">Saved privately for ${esc(READER)}. <button class="linkish" id="del">Delete my saved details</button><span id="delc"></span></div>`;
    $('#del').onclick = () => {
      $('#delc').innerHTML = ` <span>Delete for good?</span> <button class="linkish" id="dely">Yes, delete</button> <button class="linkish" id="deln">Keep</button>`;
      $('#deln').onclick = () => { $('#delc').innerHTML = ''; };
      $('#dely').onclick = async () => {
        try { await S.deleteMine(id); recent.drop(id); box.innerHTML = `<div class="note">Deleted. Your details are no longer saved.</div>`; }
        catch (e) { toast(`Couldn’t delete: ${e.message}`); }
      };
    };
  } else if (c.saveErr) box.innerHTML = `<div class="note">This reading couldn’t be saved for ${esc(READER)} (${esc(c.saveErr)}). It’s still on this phone.</div>`;
  else if (c.consent === false) box.innerHTML = `<div class="note">Not saved. This reading lives only on this phone.</div>`;
  const startEdit = () => {
    state = { step: 1, first: person.first, last: person.last || '', birthName: person.birthName || '', sameName: !person.birthName, date: person.date, time: person.time || '', timeKnown: !!person.time,
      place: person.place, forStaff: false, consent: true, dpart: 'day', editMine: { person, c } };
    window.scrollTo(0, 0); render();
  };
  const et = $('#edtop'); if (et) et.onclick = startEdit;
}

const PANES = {
  chart(R) {
    const C = R.chart;
    const rows = C.bodies.map(b => `<tr data-info="body:${b.name}"><td>${g(b.name)} ${b.name}</td><td class="n">${b.text}${b.retrograde ? ' <span class="tag">Rx</span>' : ''}</td>${R.timeKnown ? `<td class="n">${ord(b.house)}</td>` : ''}</tr>`).join('');
    const angRows = R.timeKnown ? `<tr data-info="body:Ascendant"><td>Ascendant</td><td class="n">${C.angles.asc.text}</td><td class="n">1st</td></tr><tr data-info="body:Midheaven"><td>Midheaven</td><td class="n">${C.angles.mc.text}</td><td class="n">${ord(C.angles.mc.house)}</td></tr>` : '';
    const moonNote = !R.timeKnown ? `<div class="note">No birth time, so the chart is drawn for noon with Aries on the left. Rising sign and houses are left out.${R.moonSignStable ? ` The Moon was in ${R.moonSigns[0]} all day, so that’s certain.` : ` The Moon changed sign that day (${R.moonSigns.join(' to ')}), so it depends on the time.`}</div>` : '';
    const houses = R.timeKnown ? `<h3>Houses</h3><table><thead><tr><th>House</th><th>Sign</th><th class="n">Ruler</th></tr></thead><tbody>${C.houses.map(h => `<tr data-info="house:${h.house}"><td>${ord(h.house)}</td><td><span class="sym">${SIGN_GLYPH[E.SIGNS.indexOf(h.sign)]}︎</span> ${h.sign}</td><td class="n">${h.ruler}</td></tr>`).join('')}</tbody></table>` : '';
    return `<p class="tapnote">Tap anything to read what it means.</p><div class="card"><div class="fig">${wheel(R)}</div></div>${moonNote}
      <h3>Planets</h3><table><thead><tr><th>Body</th><th class="n">Position</th>${R.timeKnown ? '<th class="n">House</th>' : ''}</tr></thead><tbody>${rows}${angRows}</tbody></table>
      ${houses}
      <h3>Aspects</h3><ul class="list">${C.aspects.map((a, i) => `<li data-info="aspect:${i}">${g(a.a)} ${a.a} <b class="serif" style="font-weight:400">${a.type}</b> ${g(a.b)} ${a.b} <span class="muted small">· ${a.orb.toFixed(1)}° orb</span></li>`).join('')}</ul>`;
  },
  design(R) {
    const H = R.hd, st = R.hdStable;
    const maybe = k => (!R.timeKnown && st && !st[k]) ? ' <span class="tag">depends on time</span>' : '';
    const act = (a, b) => `<tr><td>${g(a.body)} ${a.body}</td><td class="n" style="color:var(--pers)" data-info="gate:${a.gate}">${a.gate}.${a.line}</td><td class="n" style="color:var(--design)" data-info="gate:${b.gate}">${b.gate}.${b.line}</td></tr>`;
    return `<p class="tapnote">Tap anything to read what it means.</p><div class="card"><div class="fig bg">${bodygraph(H)}</div>
      <div class="key"><span><i style="background:var(--pers)"></i>Personality (conscious)</span><span><i style="background:var(--design)"></i>Design (unconscious)</span></div></div>
      ${!R.timeKnown ? `<div class="note">Without a birth time, anything marked “depends on time” could be different. The rest holds for the whole day.</div>` : ''}
      <div class="card"><dl class="facts">
        <div data-info="hd:type"><dt>Type</dt><dd>${H.type}${maybe('type')}</dd></div><div data-info="hd:type"><dt>Strategy</dt><dd>${H.strategy}${maybe('type')}</dd></div>
        <div data-info="hd:authority"><dt>Authority</dt><dd>${H.authority}${maybe('authority')}</dd></div><div data-info="hd:profile"><dt>Profile</dt><dd>${H.profile}${maybe('profile')}</dd></div>
        <div data-info="hd:definition"><dt>Definition</dt><dd>${H.definition}${maybe('channels')}</dd></div><div data-info="hd:type"><dt>Signature / not-self</dt><dd>${H.signature} / ${H.notSelf}${maybe('type')}</dd></div>
        <div style="grid-column:1/-1" data-info="hd:cross"><dt>Incarnation cross</dt><dd>${H.cross.text}${maybe('cross')}</dd></div>
      </dl></div>
      <h3>Defined channels</h3>${H.channels.length ? `<ul class="list">${H.channels.map(c => `<li data-info="channel:${c.key}"><b class="serif" style="font-weight:400">${c.key}</b> · Channel of ${c.name}<br><span class="small muted">${c.centers[0]} to ${c.centers[1]}</span></li>`).join('')}</ul>` : '<p class="muted">No defined channels: every center is open.</p>'}
      <h3>Centers</h3><ul class="list">${H.centers.map(c => `<li data-info="center:${c.name}">${c.name} <span class="muted small">· ${c.defined ? 'defined' : 'open'}</span></li>`).join('')}</ul>
      <h3>Activations</h3><table><thead><tr><th>Planet</th><th class="n">Personality</th><th class="n">Design</th></tr></thead><tbody>${H.personality.map((a, i) => act(a, H.design[i])).join('')}</tbody></table>
      <h3>Gates</h3><ul class="list">${H.gates.map(n => `<li data-info="gate:${n}"><b class="serif" style="font-weight:400">${n}</b> · ${E.GATE_NAMES[n]} <span class="small muted">· ${E.GATE_CENTER[n]}</span></li>`).join('')}</ul>
      <p class="small muted" style="margin-top:14px">Design moment: ${H.designDate.toUTCString().replace('GMT', 'UTC')}</p>`;
  },
  numbers(R) {
    const N = NUMO.compute(window.__person), cell = (k, r) => r ? `<div class="ncell" data-info="num:${k}"><span>${NUMO.POSITION[k].title}</span><b>${r.value}</b><em>${esc(NUMO.NUM[r.value].word)}</em></div>` : '';
    const kd = [['lifePath', N.lifePath], ['birthday', N.birthday], ['expression', N.expression], ['soul', N.soul], ['personality', N.personality]].filter(([, r]) => r && r.karmic);
    const sd = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `<p class="tapnote">Tap any number to read what it means.</p>
      <div class="ncell big" data-info="num:lifePath"><span>Life path</span><b>${N.lifePath.value}</b><em>${esc(NUMO.NUM[N.lifePath.value].word)}</em></div>
      <div class="ngrid">${cell('birthday', N.birthday)}${cell('expression', N.expression)}${cell('soul', N.soul)}${cell('personality', N.personality)}${cell('maturity', N.maturity)}</div>
      <h3>Right now</h3><div class="ngrid">${cell('personalYear', N.personalYear)}${cell('personalMonth', N.personalMonth)}</div>
      <p class="small muted">Personal year ${N.personalYear.value}: ${sd(N.personalYear.from)} to ${sd(N.personalYear.to)}.</p>
      ${kd.length ? `<h3>Karmic debt</h3><ul class="list">${kd.map(([k, r]) => `<li data-info="num:${k}">${NUMO.POSITION[k].title}: ${esc(NUMO.KARMIC_TEXT[r.karmic])}</li>`).join('')}</ul>` : ''}
      <p class="small muted" style="margin-top:14px">${window.__person.birthName ? `Name numbers use the full birth name, “${esc(N.name)}”.` : `Name numbers use “${esc(N.name)}”. For the most accurate expression, soul urge and personality, numerologists use the full birth name (first, middle and last, as on the birth certificate), which can be added at the start of a reading.`}</p>`;
  },
  year(R) {
    if (!R.timeKnown) return `<div class="note">Annual profections count houses from the rising sign, so they need a birth time. Add a time to see the theme of this year.</div>`;
    const cur = R.profection.age, age = selAge === null ? cur : selAge, P = profAt(R, age), lord = R.chart.bodies.find(b => b.name === P.timeLord);
    const isNow = age === cur, [yearTxt, lordTxt] = K.year(R, P);
    const hits = isNow ? R.transits.aspects.filter(a => a.natal === P.timeLord || a.transit === P.timeLord) : [];
    const last = Math.max(100, cur + 12), ages = Array.from({ length: last + 1 }, (_, i) => i);
    return `<div class="years" role="tablist" aria-label="Choose a year">${ages.map(x => { const q = profAt(R, x); return `<button data-age="${x}" aria-selected="${x === age}"><b>${q.start.getFullYear()}</b><span>${x === cur ? 'Now' : x === cur + 1 ? 'Next' : 'Age ' + x}</span></button>`; }).join('')}</div>
      <div class="card" data-info="year:${age}"><p class="muted small">${isNow ? 'This year · ' : age === cur + 1 ? 'Next year · ' : ''}Age ${P.age} · ${fmtDate(P.start)} to ${fmtDate(P.end)}</p>
      <h2>A ${ord(P.house)} house year, in ${P.sign}</h2>
      <p>${esc(yearTxt)}</p><p>${esc(lordTxt)}</p>
      <p class="small muted">Time lord: ${g(P.timeLord)} ${P.timeLord}, at ${lord.text} in your ${ord(lord.house)} house${lord.retrograde ? ', retrograde' : ''}.</p></div>
      ${isNow ? `<h3>The time lord right now</h3>${hits.length ? `<ul class="list">${hits.map(a => `<li data-info="transit:${R.transits.aspects.indexOf(a)}">${a.transit === P.timeLord ? `Transiting ${a.transit} ${a.type} your ${a.natal}` : `${a.transit} ${a.type} your natal ${a.natal}`} <span class="muted small">· ${a.orb.toFixed(1)}°</span>${spanLine(a)}</li>`).join('')}</ul>` : '<p class="muted">No close transits to or from the time lord at the moment.</p>'}`
        : `<p class="small muted"><button class="linkish" data-age="${cur}">Back to this year</button></p>`}
      <h3>The twelve-year cycle</h3><p class="small muted">The same house comes back every 12 years: ages ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => (age % 12) + 12 * k).filter(x => x <= last).join(', ')}.</p>
      <table><tbody>${Array.from({ length: 12 }, (_, i) => { const x = age - age % 12 + i, sg = R.chart.houses[i]; return `<tr data-age="${x}"${x === age ? ' style="background:var(--oat)"' : ''}><td>Age ${x}</td><td>${ord(i + 1)} house</td><td>${sg.sign}</td><td class="n">${sg.ruler}</td></tr>`; }).join('')}</tbody></table>`;
  },
  now(R) {
    const T_ = R.transits;
    return `<p class="muted small">As of ${T_.at.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}. Tap one to read it.</p>
      <h3>Touching your chart</h3>${T_.aspects.length ? `<ul class="list">${T_.aspects.map((a, i) => `<li data-info="transit:${i}">${g(a.transit)} ${a.transit} <b class="serif" style="font-weight:400">${a.type}</b> your ${g(a.natal)} ${a.natal} <span class="muted small">· ${a.orb.toFixed(1)}°</span>${spanLine(a)}</li>`).join('')}</ul>` : '<p class="muted">A quiet sky: no close transits right now.</p>'}
      <h3>Where the planets are</h3><table><thead><tr><th>Planet</th><th class="n">Position</th>${R.timeKnown ? '<th class="n">Your house</th>' : ''}</tr></thead><tbody>${T_.sky.map(s => `<tr data-info="sky:${s.name}"><td>${g(s.name)} ${s.name}</td><td class="n">${s.text}${s.retrograde ? ' <span class="tag">Rx</span>' : ''}</td>${R.timeKnown ? `<td class="n">${ord(s.natalHouse)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  }
};

/* ---------- tap-to-read: what it is in general, then what it means for this person ---------- */
const P_ = (t, x) => `<h4>${t}</h4><p>${x}</p>`;
const gen = (t, x) => `<h4>${t}</h4><p>${x}</p>`;
const mine = (t, x) => `<div class="mine"><h4>${t}</h4><p>${x}</p></div>`;
function bodyOf(R, name) {
  const C = R.chart;
  if (name === 'Ascendant') return { name, sign: C.angles.asc.sign, text: C.angles.asc.text, house: 1 };
  if (name === 'Midheaven') return { name, sign: C.angles.mc.sign, text: C.angles.mc.text, house: C.angles.mc.house };
  return C.bodies.find(b => b.name === name);
}
function info(R, kind, key) {
  const C = R.chart, H = R.hd;
  if (kind === 'body') {
    const b = bodyOf(R, key); if (!b) return null;
    const asp = C.aspects.filter(a => a.a === key || a.b === key);
    const houseTxt = R.timeKnown && b.house ? ` · ${ord(b.house)} house` : '';
    const personal = K.placement(R, key) || `${key} in ${b.sign}. It ${M.SIGNS[b.sign].how}.`;
    return { title: `${g(key)} ${key} in ${b.sign}${houseTxt}`, html:
      gen(`What the ${key} is`, M.PLANETS[key].what) + gen(`About ${b.sign}`, M.SIGNS[b.sign].what) +
      (R.timeKnown && b.house && key !== 'Ascendant' ? gen(`The ${ord(b.house)} house`, T.HOUSE_LIFE[b.house]) : '') +
      mine(`Your ${key} in ${b.sign}`, esc(personal)) +
      (asp.length ? `<h4>Talking to other planets</h4><ul class="list">${asp.map(a => `<li><b>${a.a} ${a.type} ${a.b}.</b> ${esc(K.aspectText(R, a))}</li>`).join('')}</ul>` : '') };
  }
  if (kind === 'house') {
    const h = C.houses[+key - 1], hm = M.HOUSES[key], ruler = C.bodies.find(b => b.name === h.ruler), inside = C.bodies.filter(b => b.house === +key);
    return { title: `${ord(+key)} house in ${h.sign}`, html: gen(`The ${ord(+key)} house`, `${hm.what} ${T.HOUSE_LIFE[key]}`) +
      mine(`With ${h.sign} here`, `You approach ${hm.arena} in a way that ${M.SIGNS[h.sign].how}. The gift is ${M.SIGNS[h.sign].gift}; the thing to watch is ${M.SIGNS[h.sign].watch}.`) +
      mine(`Its ruler, ${h.ruler}`, `${h.sign} is ruled by ${h.ruler}, which sits in ${ruler.sign} in your ${ord(ruler.house)} house. So the story of this house is tied to ${M.HOUSES[ruler.house].arena}.`) +
      mine('Planets here', inside.length ? `${inside.map(b => b.name).join(', ')} ${inside.length > 1 ? 'live' : 'lives'} in this house, adding ${inside.length > 1 ? 'their' : 'its'} energy to this part of life.` : 'No planets live here. That doesn’t make it unimportant; the ruler and transits show how it’s activated.') };
  }
  if (kind === 'aspect') {
    const a = C.aspects[+key]; if (!a) return null;
    return { title: `${a.a} ${a.type} ${a.b}`, html: gen(`What a ${a.type} is`, M.ASPECTS[a.type].what) + mine('In your chart', `${esc(K.aspectText(R, a))} The orb is ${a.orb.toFixed(1)}°; the tighter the orb, the louder it is.`) };
  }
  if (kind === 'transit') {
    const a = R.transits.aspects[+key]; if (!a) return null;
    return { title: `${a.transit} ${a.type} your ${a.natal}`, html: gen('What transits are', 'Transits are where the planets are today, measured against where they were when you were born. When a moving planet makes an aspect to one of yours, it activates that part of you for a while.') +
      gen(`What a ${a.type} is`, M.ASPECTS[a.type].what) + mine('For you, now', esc(K.transit(R, a))) };
  }
  if (kind === 'sky') {
    const s = R.transits.sky.find(x => x.name === key); if (!s) return null;
    return { title: `${g(key)} ${key} now in ${s.sign}`, html: gen(`What ${key} is`, M.PLANETS[key].what) + mine('Right now', `${key} is in ${s.sign}${s.retrograde ? ', retrograde' : ''}. Its themes, ${M.PLANETS[key].short.split(',')[0]}, are expressed in a way that ${M.SIGNS[s.sign].how}.${R.timeKnown ? ` For you it’s moving through your ${ord(s.natalHouse)} house: ${M.HOUSES[s.natalHouse].arena}.` : ''} ${T.TRANSITING[key] || ''}`) };
  }
  if (kind === 'year') {
    const P = profAt(R, +key), [y, l] = K.year(R, P);
    return { title: `Age ${P.age}: a ${ord(P.house)} house year`, html: gen('What profections are', 'Annual profections are an ancient timing technique. Each birthday, the focus moves one house forward from your rising sign, cycling every 12 years. The planet that rules that sign becomes your “time lord” for the year, and transits to and from it matter more than usual.') +
      mine('This year’s theme', esc(y)) + mine(`${P.timeLord} as time lord`, esc(l)) };
  }
  if (kind === 'hd') {
    if (key === 'type') return { title: H.type, html: gen('What Human Design is', 'Human Design blends astrology, the I Ching, the chakras and more into a map of how your energy works. Think of it as an experiment to try, not a rulebook.') + gen('What type is', 'Your type describes how your energy is built to move: how you best engage with life, make things happen and avoid burning out. It comes from which centers are defined and how they connect.') +
      mine(`You, as a ${H.type}`, K.hdType(R).map(esc).join('</p><p>')) + mine('Strategy', `${H.strategy}.`) + mine('Signature and not-self', `Living in alignment tends to feel like ${H.signature.toLowerCase()}. ${H.notSelf} is the signal that you’ve drifted.`) };
    if (key === 'authority') return { title: `${H.authority} authority`, html: gen('What authority is', 'Authority is how you make decisions that are correct for you. It sits in the body, not the mind: the mind is a wonderful advisor and a poor decider.') + mine('Yours', esc(K.hdAuth(R))) };
    if (key === 'profile') return { title: `${H.profile} profile`, html: gen('What a profile is', 'Your profile is the costume your purpose wears. The first number is conscious, who you know yourself to be; the second is unconscious, how others often experience you.') + mine('Yours', esc(K.hdProfile(R))) };
    if (key === 'definition') return { title: H.definition, html: gen('What definition is', 'Definition describes how your defined centers connect, which shapes how you process life and who helps you feel whole.') + mine('Yours', M.HD_DEFINITION[H.definition] || '') + mine('Your centers', esc(K.hdCenters(R))) };
    if (key === 'cross') return { title: 'Incarnation cross', html: gen('What the cross is', 'Your incarnation cross is made from the gates of your conscious and unconscious Sun and Earth. It’s often described as your life theme, and it comes into focus as you live by your strategy and authority.') +
      mine('Yours', `${H.cross.text}: ${H.cross.gates.map(n => `${n}, ${esc(K.gate(n).split(':')[0].toLowerCase())}`).join('; ')}. ${H.cross.angle === 'Right Angle' ? 'A Right Angle cross is a personal path: your purpose unfolds through your own life.' : H.cross.angle === 'Left Angle' ? 'A Left Angle cross is transpersonal: your purpose unfolds through relationships and the people you meet.' : 'A Juxtaposition cross is a fixed, steady path: you are here to hold a very specific theme.'}`) };
  }
  if (kind === 'center') {
    const x = K.center(R, key);
    return { title: `${key} center · ${x.defined ? 'defined' : 'open'}`, html: gen(`What the ${key} center is`, x.general) + gen('Defined and open', 'Defined centers are consistent energy you broadcast. Open centers are where you take in and amplify others, and where your deepest wisdom can grow.') + mine('Yours', x.mine) };
  }
  if (kind === 'channel') {
    const ch = H.channels.find(x => x.key === key);
    return { title: `Channel of ${ch.name} (${key})`, html: gen('What a channel is', `A channel connects two centers. When both of its gates are active, the channel is defined: a reliable life theme that is always “on” for you. This one links the ${ch.centers[0]} and ${ch.centers[1]}.`) + mine('For you', esc(K.channel(key))) };
  }
  if (kind === 'gate') {
    const n = +key, who = [H.personality.some(a => a.gate === n) && 'personality (conscious)', H.design.some(a => a.gate === n) && 'design (unconscious)'].filter(Boolean).join(' and ');
    return { title: `Gate ${n} · ${E.GATE_NAMES[n]}`, html: gen('What a gate is', 'Gates are 64 specific themes, one for each I Ching hexagram, spread across the centers. The people around you can complete one of your gates into a channel, which is why some people feel so energising to be with.') +
      mine('Yours', `${esc(K.gate(n))} It sits in your ${E.GATE_CENTER[n]} center, and you carry it on your ${who} side.`) };
  }
  if (kind === 'num') {
    const N = NUMO.compute(window.__person), r = N[key], P = NUMO.POSITION[key]; if (!r) return null;
    const how = key === 'lifePath' ? (() => { const P = N.lifePath.parts, w = (r, v) => r === v ? `${v}` : `${r} → ${v}`; return ` Each part is reduced on its own, then added: month ${w(P.raw.month, P.month)}, day ${w(P.raw.day, P.day)}, year ${w(P.raw.year, P.year)}; ${P.month} + ${P.day} + ${P.year} = ${N.lifePath.path.join(' → ')}.`; })() : key === 'maturity' ? ` Yours: life path ${N.lifePath.value} + expression ${N.expression.value} = ${r.path.join(' → ')}.` : r.path.length > 1 ? ` Yours reduces ${r.path.join(' → ')}.` : '';
    return { title: `${P.title} ${r.value}`, html: gen(`What the ${P.title.toLowerCase()} number is`, P.what + how) + gen(`The number ${r.value}`, `${esc(NUMO.NUM[r.value].word)}. ${esc(NUMO.NUM[r.value].core)}`) +
      mine('For you', esc(NUMO.about(key, r))) + (r.karmic ? mine('Karmic debt', esc(NUMO.KARMIC_TEXT[r.karmic])) : '') };
  }
  return null;
}
function openSheet(it) {
  let sh = $('#sheet');
  if (!sh) { sh = document.createElement('div'); sh.id = 'sheet'; document.body.appendChild(sh); }
  sh.innerHTML = `<div class="scrim"></div><div class="panel" role="dialog" aria-modal="true" aria-labelledby="sht"><div class="grab"></div><button class="x" aria-label="Close">×</button><h2 id="sht">${it.title}</h2>${it.html}</div>`;
  sh.className = 'open'; document.body.style.overflow = 'hidden';
  const close = () => { sh.className = ''; document.body.style.overflow = ''; };
  sh.querySelector('.scrim').onclick = close; sh.querySelector('.x').onclick = close; sh.querySelector('.x').focus();
  document.onkeydown = e => { if (e.key === 'Escape') close(); };
}
app.addEventListener('click', e => {
  const ag = e.target.closest('[data-age]'); if (ag && window.__paint) { selAge = +ag.dataset.age; window.__paint(); return; }
  const el = e.target.closest('[data-info]'); if (!el || !window.__reading) return;
  const [kind, key] = el.dataset.info.split(/:(.*)/s); const it = info(window.__reading, kind, key); if (it) openSheet(it);
});

/* ---------- Felicia's dashboard ---------- */
let people = null, query = '';
function loginScreen(msg) {
  app.innerHTML = `<div class="top"><button class="back" id="home" aria-label="Back">←</button><div class="dots"></div></div><section class="screen q">
    <h1>${esc(READER)}’s readings</h1><p class="muted">Log in to see everyone’s charts and group readings.</p>
    <form id="lf"><label class="lab" for="em">Email</label><input class="field" id="em" type="email" autocomplete="username" autocapitalize="off" required>
    <label class="lab" for="pw">Password</label><input class="field" id="pw" type="password" autocomplete="current-password" required>
    <div class="err" id="err">${esc(msg || '')}</div><div class="row"><button class="btn wide">Log in</button></div></form>
    <p class="hint">Forgot your password? Maxie can reset it.</p></section>`;
  $('#home').onclick = () => go('');
  $('#em').focus();
  $('#lf').onsubmit = async e => { e.preventDefault(); const b = $('#lf button'); b.disabled = true; b.textContent = 'Logging in…';
    try { staff = await S.signIn($('#em').value.trim(), $('#pw').value); if (!staff.role) { await S.signOut(); staff = null; loginScreen('That account isn’t set up as a reader yet. Ask Maxie to add it.'); return; } route(); }
    catch (err) { b.disabled = false; b.textContent = 'Log in'; $('#err').textContent = /invalid/i.test(err.message) ? 'That email and password don’t match.' : err.message; } };
}
async function needStaff() {
  if (staff) return true;
  try { staff = await S.session(); } catch { staff = null; }
  if (staff && staff.role) return true;
  staff = null; loginScreen(); return false;
}
async function dashboard() {
  if (!(await needStaff())) return;
  app.innerHTML = `<div class="top dash"><button class="linkish homelink" id="home">← Back to home</button></div><h1 class="dashtitle">${esc(READER)}’s readings</h1>
    <section class="screen">
    ${staff.preview ? `<div class="note">Preview mode: there’s no shared database here, so this list only holds readings made on this device. On the real site, everyone’s readings appear here.</div>` : ''}
    <div class="seg" role="tablist" aria-label="Show"><button role="tab" data-d="people" aria-selected="${dtab === 'people'}">Individuals</button><button role="tab" data-d="groups" aria-selected="${dtab === 'groups'}">Groups</button></div>
    <div id="grp" ${dtab === 'groups' ? '' : 'hidden'}><ul class="people" id="glist"><li class="muted">Loading…</li></ul></div>
    <div id="ppl" ${dtab === 'people' ? '' : 'hidden'}>
    <div class="searchrow"><input class="field search" id="q" type="search" placeholder="Search name, place or sign" value="${esc(query)}" aria-label="Search people" autocomplete="off"><button class="btn" id="new">New</button></div>
    <div class="listhead"><p class="small muted" id="count"></p><button class="chip" id="sel" aria-pressed="${selecting}">${selecting ? 'Done' : 'Select'}</button></div>
    <ul class="people" id="list"><li class="muted">Loading…</li></ul><div id="selbar"></div>
    <p class="foot"><button class="linkish" id="csv">Download everyone (CSV)</button></p></div>
    ${staff.preview ? '' : `<p class="foot">Logged in as ${esc(staff.email)} · <button class="linkish" id="out">Log out</button></p>`}</section>`;
  $('#home').onclick = () => { selecting = false; picked.clear(); go(''); };
  if (!staff.preview) $('#out').onclick = async () => { await S.signOut(); staff = null; people = null; go(''); };
  $('#new').onclick = () => { state = { step: 1, first: '', last: '', date: '', time: '', timeKnown: true, place: null, forStaff: true, consent: true, dpart: null }; render(); };
  $('#csv').onclick = () => { if (!people) { toast('Still loading'); return; } downloadCsv(people); };
  $('#q').oninput = e => { query = e.target.value; paintList(); };
  $('#sel').onclick = () => { selecting = !selecting; if (!selecting) picked.clear(); $('#sel').setAttribute('aria-pressed', selecting); $('#sel').textContent = selecting ? 'Done' : 'Select'; paintList(); };
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { dtab = b.dataset.d; app.querySelectorAll('[data-d]').forEach(x => x.setAttribute('aria-selected', x === b)); $('#ppl').hidden = dtab !== 'people'; $('#grp').hidden = dtab !== 'groups'; });
  const timer = setTimeout(() => { if (!people) $('#list').innerHTML = '<li class="muted">Still loading… check your connection.</li>'; }, 10000);
  try { [people, groups] = await Promise.all([S.list(), S.groups().catch(() => [])]); } catch (e) { clearTimeout(timer); $('#list').innerHTML = `<li class="err">Couldn’t load: ${esc(e.message)}</li>`; return; }
  clearTimeout(timer); paintGroups(); paintList();
}
function downloadCsv(list) {
  const cell = v => { let t = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const head = ['First name', 'Last name', 'Full birth name', 'Birth date', 'Birth time', 'Birth place', 'Country', 'Latitude', 'Longitude', 'Time zone', 'Added', 'Added by'];
  const rows = list.map(p => [p.first, p.last, p.birthName || '', p.date, p.time ? fmtTime12(p.time) : 'unknown', p.place?.label, p.place?.country, p.place?.lat, p.place?.lon, p.place?.tz,
    p.createdAt ? String(p.createdAt).slice(0, 10) : '', p.source === 'felicia' ? READER : 'Visitor']);
  const csv = '\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `readings-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(`Downloaded ${list.length} ${list.length === 1 ? 'person' : 'people'}`);
}
let selecting = false, groups = [], dtab = 'people';
/* Pull down at the top of the dashboard to reload everyone. */
async function refreshDash() {
  try { [people, groups] = await Promise.all([S.list(), S.groups().catch(() => groups)]); paintGroups(); paintList(); toast('Up to date'); }
  catch (e) { toast(`Couldn’t refresh: ${e.message}`); }
}
(() => {
  let y0 = null, d = 0, busy = false;
  const bar = () => $('#ptr') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ptr' }));
  const on = () => location.hash === '#felicia' && staff && !busy && !document.querySelector('#sheet.open');
  window.addEventListener('touchstart', e => { y0 = on() && window.scrollY <= 0 ? e.touches[0].clientY : null; d = 0; }, { passive: true });
  window.addEventListener('touchmove', e => { if (y0 === null) return; d = Math.max(0, e.touches[0].clientY - y0); if (window.scrollY > 0) { d = 0; } const p = bar(); p.className = ''; p.style.height = Math.min(d * 0.5, 64) + 'px'; p.textContent = d > 110 ? 'Let go to refresh' : 'Pull to refresh'; }, { passive: true });
  window.addEventListener('touchend', async () => { if (y0 === null) return; y0 = null; const p = bar(); p.className = 'go';
    if (d > 110) { busy = true; p.style.height = '44px'; p.textContent = 'Refreshing…'; await refreshDash(); busy = false; }
    p.style.height = '0'; d = 0; });
})();
const picked = new Set();
function paintGroups() {
  const box = $('#glist'); if (!box) return;
  const live = groups.filter(gr => gr.ids.length >= 2), nm = id => { const p = (people || []).find(x => x.id === id); return p ? p.first : null; };
  box.innerHTML = live.length ? live.map(gr => `<li><a href="#g-${esc(gr.id)}"><span class="pname serif">${esc(gr.name)}</span><span class="psigns">${esc(fmtNames(gr.ids.map(nm).filter(Boolean)))}</span><span class="pmeta">${gr.ids.length} people${gr.createdAt ? ` · saved ${esc(new Date(gr.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}` : ''}</span></a></li>`).join('')
    : `<li class="empty"><p class="serif">No saved groups yet.</p><p class="muted small">In Individuals, tap Select, pick two or more people and tap Read together. Then save the group to find it here.</p></li>`;
}
function paintList() {
  const q = query.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  const hay = p => [p.first, p.last, p.place?.label, p.summary?.sun, p.summary?.moon, p.summary?.rising, p.summary?.type, p.date].join(' ').toLowerCase();
  const rows = (people || []).filter(p => words.every(w => hay(p).includes(w)));
  $('#count').textContent = people.length ? `${rows.length === people.length ? people.length : `${rows.length} of ${people.length}`} ${people.length === 1 ? 'person' : 'people'}` : '';
  const body = p => { const s = p.summary || {}; return `<span class="pname serif">${esc(p.first)} ${esc(p.last)}</span>
      <span class="psigns">${s.sun ? `${g('Sun')} ${esc(s.sun)}` : ''}${s.moon ? ` · ${g('Moon')} ${esc(s.moon)}` : ''}${s.rising ? ` · ↑ ${esc(s.rising)}` : ''}${s.type ? ` · ${esc(s.type)}` : ''}</span>
      <span class="pmeta">${esc(fmtBirth(p.date))} · ${esc(p.place?.label || '')}${p.createdAt ? ` · added ${esc(new Date(p.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}` : ''}</span>`; };
  $('#list').innerHTML = !people.length ? `<li class="empty"><p class="serif">No readings yet.</p><p class="muted small">When someone gets their reading on the site, they’ll appear here. Tap New to read for someone yourself.</p></li>`
    : !rows.length ? `<li class="muted">No one matches “${esc(query)}”.</li>`
    : rows.map(p => selecting ? `<li><button class="pick-row" data-pid="${esc(p.id)}" aria-pressed="${picked.has(p.id)}"><span class="tick" aria-hidden="true"></span><span class="pbody">${body(p)}</span></button></li>`
      : `<li><a href="#p-${esc(p.id)}">${body(p)}</a></li>`).join('');
  app.querySelectorAll('.pick-row').forEach(b => b.onclick = () => { const id = b.dataset.pid; picked.has(id) ? picked.delete(id) : picked.add(id); b.setAttribute('aria-pressed', picked.has(id)); paintSelbar(); });
  paintSelbar();
}
function paintSelbar() {
  const bar = $('#selbar'); if (!bar) return;
  if (!selecting) { bar.innerHTML = ''; return; }
  const n = picked.size, names = (people || []).filter(p => picked.has(p.id)).map(p => p.first);
  bar.innerHTML = `<div class="selbar"><div class="small">${n ? esc(names.slice(0, 4).join(', ') + (n > 4 ? ` and ${n - 4} more` : '')) : 'Tap people to pick them'}</div>
    <div class="selbtns"><button class="btn ghost" id="selcsv" ${n ? '' : 'disabled'}>Export${n ? ' ' + n : ''} to CSV</button><button class="btn" id="together" ${n >= 2 ? '' : 'disabled'}>Read ${n >= 2 ? n : ''} together</button></div></div>`;
  $('#selcsv').onclick = () => { const chosen = (people || []).filter(p => picked.has(p.id)); if (chosen.length) downloadCsv(chosen); };
  $('#together').onclick = () => { try { sessionStorage.setItem('felicia.together', JSON.stringify([...picked])); } catch {} selecting = false; picked.clear(); go('#together'); };
}

/* ---------- group readings ---------- */
const GR = window.Group;
let gview = null; // {members, ids, saved, tab, pair}
function nameMembers(list) {
  const firsts = {}; list.forEach(p => firsts[p.first] = (firsts[p.first] || 0) + 1);
  return list.map(p => ({ id: p.id, person: p, name: firsts[p.first] > 1 && p.last ? `${p.first} ${p.last[0]}.` : p.first, R: computeFor(p) }));
}
async function sharedGroupPage(sid) {
  app.innerHTML = '<div class="loading"><p class="serif muted">Opening the group reading…</p></div>';
  let d = null; try { d = await S.sharedGroup(sid); } catch {}
  const list = d ? (d.members || []).map((m, i) => ({ ...m, id: 'm' + i, time: m.time || null })) : [];
  if (list.length < 2) { app.innerHTML = `<section class="screen q">${bowl}<h2>This link isn’t active.</h2><p class="muted">It may have been turned off. You can still get your own reading.</p><button class="btn" id="b">Start my reading</button></section>`; $('#b').onclick = () => go(''); return; }
  const members = nameMembers(list);
  gview = { members, ids: list.map(p => p.id), saved: null, shared: { name: d.name }, tab: members.length === 2 ? 'overview' : 'group', pair: members.length === 2 ? GR.pair(members[0], members[1]) : null, G: members.length > 2 ? GR.group(members) : null };
  paintGroup(true);
}
async function groupPage(kind, gid) {
  if (!(await needStaff())) return;
  app.innerHTML = '<div class="loading"><p class="serif muted">Reading the group…</p></div>';
  try { if (!people) people = await S.list(); if (kind === 'saved' || !groups.length) groups = await S.groups().catch(() => []); } catch (e) { app.innerHTML = `<section class="screen q"><h2>Couldn’t load.</h2><p class="muted">${esc(e.message)}</p></section>`; return; }
  let ids = [], saved = null;
  if (kind === 'saved') { saved = groups.find(gr => gr.id === gid); ids = saved ? saved.ids : []; }
  else { try { ids = JSON.parse(sessionStorage.getItem('felicia.together')) || []; } catch {} }
  const list = ids.map(id => people.find(p => p.id === id)).filter(Boolean);
  if (list.length < 2) { app.innerHTML = `<section class="screen q"><h2>Pick at least two people.</h2><p class="muted">${saved ? 'Some people in this group were deleted.' : ''}</p><button class="btn" id="b">Back to everyone</button>${saved ? ' <button class="linkish" id="dg">Delete this group</button>' : ''}</section>`;
    $('#b').onclick = () => go('#felicia'); if (saved) $('#dg').onclick = async () => { await S.deleteGroup(saved.id); groups = groups.filter(x => x.id !== saved.id); go('#felicia'); }; return; }
  const members = nameMembers(list);
  gview = { members, ids: list.map(p => p.id), saved, tab: members.length === 2 ? 'overview' : 'group', pair: members.length === 2 ? GR.pair(members[0], members[1]) : null, G: members.length > 2 ? GR.group(members) : null };
  paintGroup(true);
}
const bar = (v, cls) => `<span class="meter ${cls}"><i style="width:${v}%"></i></span>`;
const fmtNames = ns => ns.length < 3 ? ns.join(' and ') : ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1];
function paintGroup(first) {
  const V = gview, inPair = !!V.pair, P = V.pair, names = V.members.map(m => m.name);
  const title = inPair ? `${P.a.name} & ${P.b.name}` : fmtNames(names);
  const tabs = inPair ? [['overview', 'Blueprint'], ['click', 'Click'], ['clash', 'Clash'], ['design', 'Design'], ['now', 'Right now']] : [['group', 'Blueprint'], ['pairs', 'Pairs'], ['now', 'Right now']];
  app.innerHTML = `<div class="top"><button class="back" id="gb" aria-label="Back">←</button><div class="dots"></div><span class="small muted toplabel">Group reading</span></div>
    <section class="screen" ${first ? '' : 'style="animation:none"'}><div class="hero"><h1>${esc(title)}</h1>
    <p class="muted small">${inPair && V.members.length > 2 ? `A pair within ${esc(fmtNames(names))}` : V.shared ? esc(V.shared.name) : V.saved ? `Saved group: ${esc(V.saved.name)}` : `${V.members.length} people`}</p></div>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-gt="${k}" aria-selected="${V.tab === k}">${l}</button>`).join('')}</div>
    <div id="gpane">${V.tab === 'now' ? nowPane(inPair ? [P.a, P.b] : V.members) : inPair ? PAIR_PANES[V.tab](P) : GROUP_PANES[V.tab](V.G)}</div>
    ${V.shared ? `<div class="row"><button class="btn wide" id="own">Get your own reading</button></div>` : V.members.length > 2 && inPair ? '' : `<div class="card staff" id="gsave">${V.saved ? `<p class="small muted" style="margin:0">Saved as “${esc(V.saved.name)}”.</p><div class="srow"><button class="btn ghost" id="gsh">Share group reading</button><button class="linkish" id="dg">Delete this group</button></div><div id="gshout"></div>` :
      `<label class="lab" for="gname" style="margin-top:0">Save this group to reopen or share it</label><div class="sharelink"><input class="field" id="gname" placeholder="e.g. Sunday circle" maxlength="60"><button class="btn" id="gs">Save</button></div>`}</div>`}
    <p class="foot">Cross-chart aspects use wider orbs for the Sun and Moon (7°) than other planets (5°). Harmony and friction are relative, not a verdict: friction is often where attraction and growth live.</p></section>`;
  $('#gb').onclick = () => { if (inPair && V.members.length > 2) { V.pair = null; V.tab = 'pairs'; paintGroup(); } else go(V.shared ? '' : '#felicia'); window.scrollTo(0, 0); };
  const own = $('#own'); if (own) own.onclick = () => go('');
  const gsh = $('#gsh'); if (gsh) gsh.onclick = async () => {
    try { const sid = await S.shareGroup(V.saved.id), url = `${location.origin}${location.pathname}#sg-${sid}`;
      $('#gshout').innerHTML = `<p class="small muted">Anyone with this link can see this group reading, including each person’s birth details.</p><div class="sharelink"><input class="field" readonly value="${esc(url)}" aria-label="Share link"><button class="btn" id="gcp">Copy</button></div><button class="linkish" id="gun">Turn off this link</button>`;
      $('#gcp').onclick = () => copy(url);
      $('#gun').onclick = async () => { try { await S.unshareGroup(V.saved.id); $('#gshout').innerHTML = '<p class="small muted">Link turned off.</p>'; } catch (e) { toast(e.message); } };
    } catch (e) { toast(`Couldn’t share: ${e.message}`); } };
  app.querySelectorAll('[data-gt]').forEach(b => b.onclick = () => { V.tab = b.dataset.gt; paintGroup(); });
  app.querySelectorAll('[data-pair]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.pair.split('-').map(Number); V.pair = GR.pair(V.members[i], V.members[j]); V.tab = 'overview'; paintGroup(); window.scrollTo(0, 0); });
  const gs = $('#gs'); if (gs) gs.onclick = async () => { const name = $('#gname').value.trim() || fmtNames(names); gs.disabled = true;
    try { const id = await S.saveGroup(name, V.ids); groups = await S.groups().catch(() => groups); toast('Group saved'); go('#g-' + id); } catch (e) { gs.disabled = false; toast(`Couldn’t save: ${e.message}`); } };
  const dg = $('#dg'); if (dg) dg.onclick = () => { dg.outerHTML = `<span class="small">Delete the group? People stay.</span> <button class="linkish" id="dgy">Delete</button>`;
    $('#dgy').onclick = async () => { try { await S.deleteGroup(V.saved.id); groups = groups.filter(x => x.id !== V.saved.id); toast('Group deleted'); go('#felicia'); } catch (e) { toast(e.message); } }; };
}
const the_ = n => ['Sun', 'Moon', 'North Node'].includes(n) ? 'the ' + n : n;
function nowPane(members) {
  const N = GR.now(members), today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const hit = (who, a) => `${esc(the_(a.transit).replace(/^t/, 'T'))} ${T.TRANSIT_ASPECT[a.type]} ${esc(who)}’s ${a.natal}${spanLine(a)}`;
  return `<p class="tapnote">Timing for ${today}: yearly themes (profections), personal year numbers and the planets moving over each chart now.</p>
    <div class="card"><p>${esc(N.summary)}</p></div>
    <h3>Where each of you is this year</h3><ul class="list">${N.people.map(p => `<li><b>${esc(p.name)}</b>${p.year ? ` · ${ord(p.year.house)} house year in ${p.year.sign}, ruled by ${esc(the_(p.year.timeLord))}` : ' · birth time unknown, so no yearly theme'}${p.py ? ` · personal year ${p.py}` : ''}${p.year ? `<br><span class="small">Focus: ${esc(p.year.theme)}.</span>` : ''}</li>`).join('')}</ul>
    ${N.themes.length ? `<h3>What you share right now</h3><ul class="list">${N.themes.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${N.shared.length ? `<h3>Planets touching more than one of you</h3>${N.shared.map(x => `<div class="card"><p class="serif" style="font-size:19px;margin:0 0 4px">${g(x.planet)} ${esc(x.planet)}</p><p class="small muted">${esc(x.text)}</p><ul class="list">${x.hits.map(h => `<li>${hit(h.who, h.a)}</li>`).join('')}</ul></div>`).join('')}` : ''}
    <h3>Each person’s biggest transit</h3><ul class="list">${N.people.map(p => `<li>${p.big ? hit(p.name, p.big) : `<b>${esc(p.name)}</b>: no slow planets in close contact right now, a steadier stretch.`}</li>`).join('')}</ul>`;
}
const aspLine = (a, i) => `<li data-ginfo="asp:${i}"><b>${esc(a.aWho)}’s ${a.a}</b> ${a.type} <b>${esc(a.bWho)}’s ${a.b}</b><br><span class="small">${esc(a.text)}</span></li>`;
const PAIR_PANES = {
  overview(P) {
    return `<div class="card"><div class="score"><span>Harmony</span>${bar(P.harmony, 'h')}<b>${P.harmony}</b></div><div class="score"><span>Friction</span>${bar(P.friction, 'f')}<b>${P.friction}</b></div>
      <p style="margin-top:12px">${esc(P.summary)}</p><p class="small muted">${esc(P.elements)}</p>
      <p class="small muted">${esc(NUMO.match(NUMO.compute(P.a.person).lifePath.value, NUMO.compute(P.b.person).lifePath.value).text)}</p></div>
      <h3>By area of life</h3><ul class="list">${P.areas.map(a => `<li data-ginfo="area:${a.key}"><div class="arow"><span>${a.name}</span><span class="tag">${{ easy: 'easy', work: 'needs work', mixed: 'mixed', quiet: 'quiet' }[a.verdict]}</span></div>
        <div class="score sm"><span>Harmony</span>${bar(a.harmony, 'h')}</div><div class="score sm"><span>Friction</span>${bar(a.friction, 'f')}</div></li>`).join('')}</ul>`;
  },
  click(P) { const xs = P.aspects.map((a, i) => [a, i]).filter(([a]) => a.tone === 'harmony'); return xs.length ? `<p class="tapnote">Tap one for more.</p><ul class="list">${xs.map(([a, i]) => aspLine(a, i)).join('')}</ul>` : '<p class="muted">No close harmonious contacts between these charts. Ease may come from shared values or Human Design instead.</p>'; },
  clash(P) { const xs = P.aspects.map((a, i) => [a, i]).filter(([a]) => a.tone === 'friction'); return xs.length ? `<p class="tapnote">Tap one for more.</p><ul class="list">${xs.map(([a, i]) => aspLine(a, i)).join('')}</ul>` : '<p class="muted">No close friction between these charts. A gentle connection.</p>'; },
  design(P) {
    const D = P.design, sec = (k, title, fmt) => D[k].length ? `<h3>${title}</h3><p class="small muted">${esc(GR.DESIGN_TEXT[k])}</p><ul class="list">${D[k].map(c => `<li data-ginfo="chan:${c.key}">${esc(c.key)} · Channel of ${esc(c.name)}${fmt ? `<br><span class="small muted">${esc(fmt(c))}</span>` : ''}</li>`).join('')}</ul>` : '';
    return `<div class="card"><p>${esc(P.a.name)} is a ${esc(P.a.R.hd.type)} (${esc(P.a.R.hd.profile)}); ${esc(P.b.name)} is a ${esc(P.b.R.hd.type)} (${esc(P.b.R.hd.profile)}).</p>
      ${D.newCenters.length ? `<p>Together you also define your ${fmtNames(D.newCenters)}, which neither of you has alone: that’s energy that exists only between you.</p>` : ''}
      ${D.openTogether.length ? `<p class="small muted">Still open between you: ${fmtNames(D.openTogether)}. You’ll both be sensitive to whoever else is in the room there.</p>` : '<p class="small muted">Together you define every center.</p>'}</div>
      ${sec('electro', 'Attraction: you complete each other')}${sec('companion', 'Companionship: you share these')}${sec('compromise', 'Compromise', c => `${c.who} defines it; ${c.other} has one gate`)}${sec('dominance', 'Dominance', c => `${c.who} defines it; ${c.other} is open to it`)}`;
  }
};
function lpGroup(G) {
  const lps = G.members.map(m => NUMO.compute(m.person).lifePath.value), c = {}; lps.forEach(v => c[v] = (c[v] || 0) + 1);
  const top = Object.entries(c).sort((x, y) => y[1] - x[1])[0];
  return top[1] > 1 ? `${top[1]} of you share life path ${top[0]}, ${NUMO.NUM[top[0]].word.toLowerCase()}: ${NUMO.FOCUS[top[0]]} is a shared theme for this group.` : 'Every life path here is different, so each person brings a distinct lesson to the group.';
}
const GROUP_PANES = {
  group(G) {
    const tot = Object.values(G.elements).reduce((s, v) => s + v, 0) || 1, ord_ = Object.entries(G.elements).sort((x, y) => y[1] - x[1]);
    const missing = ord_.filter(([, v]) => v === 0).map(([k]) => k);
    return `<h3>Element balance</h3><p class="small muted">Counting everyone’s Sun, Moon and rising sign.</p>
      <div class="card">${ord_.map(([k, v]) => `<div class="score"><span class="cap">${k}</span>${bar(Math.round(100 * v / tot), 'h')}<b>${v}</b></div>`).join('')}
      <p style="margin-top:12px">${esc(`Most of this group’s energy is ${ord_[0][0]}. ${GR.ELEMENT_TEXT[ord_[0][0]]}`)}${missing.length ? ` ${esc(`There’s no ${fmtNames(missing)} here, so ${missing.map(k => GR.ELEMENT_TEXT[k].split(' brings ')[1].replace(/\.$/, '')).join(' and ')} may need to come from outside the group.`)}` : ''}</p></div>
      <h3>Life path numbers</h3><div class="card"><p>${G.members.map(m => `${esc(m.name)} ${NUMO.compute(m.person).lifePath.value}`).join(' · ')}</p><p class="small muted">${esc(lpGroup(G))}</p></div>
      <h3>Human Design mix</h3><div class="card"><p>${Object.entries(G.types).map(([t, n]) => `${n} ${esc(t)}${n > 1 ? 's' : ''}`).join(', ')}.</p>
      <p class="small muted">${G.types.Projector ? 'Projectors here see the group clearly; invite their guidance. ' : ''}${G.types.Generator || G.types['Manifesting Generator'] ? 'Generators and Manifesting Generators bring the sustainable energy. ' : ''}${G.types.Manifestor ? 'A Manifestor can get things started; ask them to inform the group as they go. ' : ''}${G.types.Reflector ? 'A Reflector here mirrors how healthy the group is.' : ''}</p></div>
      <h3>What the group defines together</h3><p class="tapnote">When the group’s gates are combined, some centers become defined that no one has alone.</p>
      <ul class="list">${G.definedBy.map(c => `<li><div class="arow"><span>${c.name}</span><span class="tag">${c.people.length ? `${c.people.length} of ${G.members.length}` : c.together ? 'together' : 'open'}</span></div>
        <span class="small">${esc(GR.CENTER_GROUP[c.name][c.together ? 0 : 1])}</span>${c.people.length ? `<br><span class="small muted">Defined in ${esc(fmtNames(c.people))}</span>` : ''}</li>`).join('')}</ul>`;
  },
  pairs(G) {
    const rows = G.pairs.map(p => ({ p, i: G.members.indexOf(p.a), j: G.members.indexOf(p.b) })).sort((x, y) => (y.p.harmony - y.p.friction) - (x.p.harmony - x.p.friction));
    return `<p class="tapnote">Every pair in the group, easiest first. Tap one to read it.</p><ul class="list">${rows.map(({ p, i, j }) => `<li><button class="pairbtn" data-pair="${i}-${j}"><span class="serif">${esc(p.a.name)} & ${esc(p.b.name)}</span>
      <span class="score sm"><span>Harmony</span>${bar(p.harmony, 'h')}<b>${p.harmony}</b></span><span class="score sm"><span>Friction</span>${bar(p.friction, 'f')}<b>${p.friction}</b></span></button></li>`).join('')}</ul>`;
  }
};
function groupInfo(kind, key) {
  const P = gview && gview.pair; if (!P) return null;
  if (kind === 'asp') { const a = P.aspects[+key]; if (!a) return null;
    return { title: `${esc(a.aWho)}’s ${a.a} ${a.type} ${esc(a.bWho)}’s ${a.b}`, html: gen('What this contact is', `When one person’s planet makes an aspect to another’s, those parts of them interact. Here ${a.a === a.b ? `both people’s ${a.a}, ${M.PLANETS[a.a].short.split(',')[0]},` : `${a.aWho}’s ${a.a} (${M.PLANETS[a.a].short.split(',')[0]}) and ${a.bWho}’s ${a.b} (${M.PLANETS[a.b].short.split(',')[0]})`} meet. ${M.ASPECTS[a.type].what}`) +
      mine('For the two of you', `${esc(a.text)} The orb is ${a.orb.toFixed(1)}°; tighter means louder.`) }; }
  if (kind === 'area') { const ar = P.areas.find(x => x.key === key), xs = P.aspects.filter(a => a.area === key);
    return { title: ar.name, html: xs.length ? `<ul class="list">${xs.map(a => `<li><b>${esc(a.aWho)}’s ${a.a} ${a.type} ${esc(a.bWho)}’s ${a.b}</b> <span class="tag">${a.tone}</span><br>${esc(a.text)}</li>`).join('')}</ul>` : '<p>No close contacts here. This part of life is neutral between you: neither a strong pull nor a strain.</p>' }; }
  if (kind === 'chan') { const name = E.CHANNEL_NAMES[key];
    return { title: `Channel of ${esc(name)} (${key})`, html: gen('What this channel is about', esc(K.channel(key))) + Object.entries({ electro: 'Attraction', companion: 'Companionship', compromise: 'Compromise', dominance: 'Dominance' }).filter(([k]) => P.design[k].some(c => c.key === key)).map(([k, l]) => mine(`${l}, between you`, esc(GR.DESIGN_TEXT[k]))).join('') }; }
  return null;
}
app.addEventListener('click', e => { const el = e.target.closest('[data-ginfo]'); if (!el) return; const [k, v] = el.dataset.ginfo.split(/:(.*)/s); const it = groupInfo(k, v); if (it) openSheet(it); });
async function personPage(id) {
  if (!(await needStaff())) return;
  let p = (people || []).find(x => x.id === id);
  if (!p) { app.innerHTML = '<div class="loading"><p class="serif muted">Opening…</p></div>'; try { p = await S.get(id); } catch (e) { p = null; } }
  if (!p) { app.innerHTML = `<section class="screen q"><h2>That reading isn’t here.</h2><p class="muted">It may have been deleted.</p><button class="btn" id="b">Back to everyone</button></section>`; $('#b').onclick = () => go('#felicia'); return; }
  showReading(p, { mode: 'staff' });
}
async function staffBox(p) {
  const box = $('#staffbox');
  box.innerHTML = `<div class="card staff"><div class="srow" style="margin-top:0"><button class="btn ghost" id="ed">Edit details</button><button class="btn ghost" id="sh">Share reading</button><button class="linkish" id="dl">Delete</button></div><div id="shout"></div><div id="dlc"></div></div>`;
  $('#ed').onclick = () => {
    state = { step: 1, first: p.first, last: p.last || '', birthName: p.birthName || '', date: p.date, time: p.time || '', timeKnown: !!p.time,
      place: p.place, forStaff: true, consent: true, dpart: 'day', editId: p.id, hadBN: !!p.birthName, sameName: !p.birthName };
    window.scrollTo(0, 0); render();
  };
  $('#sh').onclick = async () => {
    try { const sid = await S.share(p.id), url = `${location.origin}${location.pathname}#s-${sid}`;
      $('#shout').innerHTML = `<p class="small muted">Anyone with this link can see ${esc(p.first)}’s reading.</p><div class="sharelink"><input class="field" readonly value="${esc(url)}" aria-label="Share link"><button class="btn" id="cp">Copy</button></div><button class="linkish" id="un">Turn off this link</button>`;
      $('#cp').onclick = () => copy(url);
      $('#un').onclick = async () => { try { await S.unshare(p.id); $('#shout').innerHTML = '<p class="small muted">Link turned off.</p>'; } catch (e) { toast(e.message); } };
    } catch (e) { toast(`Couldn’t share: ${e.message}`); }
  };
  $('#dl').onclick = () => {
    $('#dlc').innerHTML = `<p class="small">Delete ${esc(p.first)}’s details and share link for good?</p><div class="srow"><button class="btn" id="dy">Delete</button><button class="btn ghost" id="dn">Keep</button></div>`;
    $('#dn').onclick = () => { $('#dlc').innerHTML = ''; };
    $('#dy').onclick = async () => { try { await S.remove(p.id); people = (people || []).filter(x => x.id !== p.id); toast('Deleted'); go('#felicia'); } catch (e) { toast(`Couldn’t delete: ${e.message}`); } };
  };
}
async function sharedPage(sid) {
  app.innerHTML = '<div class="loading"><p class="serif muted">Opening the reading…</p></div>';
  let p = null; try { p = await S.shared(sid); } catch {}
  if (!p) { app.innerHTML = `<section class="screen q">${bowl}<h2>This link isn’t active.</h2><p class="muted">It may have been turned off. You can still get your own reading.</p><button class="btn" id="b">Start my reading</button></section>`; $('#b').onclick = () => go(''); return; }
  showReading(p, { mode: 'shared' });
}

/* ---------- routes: '' intake, #felicia dashboard, #p-<id> person, #s-<id> shared link ---------- */
function route() {
  const h = location.hash.slice(1); document.onkeydown = null;
  const sh = $('#sheet'); if (sh) { sh.className = ''; document.body.style.overflow = ''; }
  if (h === 'felicia') return dashboard();
  if (h.startsWith('p-')) return personPage(h.slice(2));
  if (h.startsWith('s-')) return sharedPage(h.slice(2));
  if (h.startsWith('sg-')) return sharedGroupPage(h.slice(3));
  if (h === 'together') return groupPage('adhoc');
  if (h.startsWith('g-')) return groupPage('saved', h.slice(2));
  if (state.forStaff) state = { ...state, step: 0, forStaff: false };
  if (state.editMine) state = { ...state, step: 0, editMine: null };
  render();
}
window.addEventListener('hashchange', route);
/* ---------- drawings ---------- */
/* ---------- drawings ---------- */
function wheel(R) {
  const C = R.chart, cx = 200, cy = 200, base = R.timeKnown ? C.angles.asc.lon : 0;
  const pos = (lon, r) => { const a = (180 + (lon - base)) * Math.PI / 180; return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const wob = (r, k) => Array.from({ length: 181 }, (_, i) => { const a = i * 2 * Math.PI / 180, rr = r + Math.sin(i * 0.21 + k) * 1.1 + Math.sin(i * 0.05 + k * 2) * 0.5; return `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
  let s = `<svg viewBox="-14 -14 428 428" role="img" aria-label="Natal chart wheel">`;
  s += `<path d="${wob(190, 1)}" fill="var(--oat)" opacity=".55"/><path d="${wob(190, 1)}" fill="none" stroke="var(--ink)" stroke-width="1.2"/><path d="${wob(150, 2)}" fill="var(--paper)" stroke="var(--ink)" stroke-width="1"/><path d="${wob(70, 3)}" fill="none" stroke="var(--line)" stroke-width="1"/>`;
  for (let i = 0; i < 12; i++) {
    const [x1, y1] = pos(i * 30, 150), [x2, y2] = pos(i * 30, 190), [tx, ty] = pos(i * 30 + 15, 170);
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--ink)" stroke-width=".8"/>`;
    s += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="17" class="sym" fill="${i % 2 ? 'var(--ink)' : 'var(--terra)'}">${SIGN_GLYPH[i]}︎</text>`;
    if (R.timeKnown) { const h = ((i - Math.floor(base / 30)) + 12) % 12 + 1, [hx, hy] = pos(i * 30 + 15, 60); s += `<text x="${hx.toFixed(1)}" y="${hy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="10" fill="var(--soft)" font-family="Figtree">${h}</text>`; }
  }
  if (R.timeKnown) for (const [lon, lab] of [[C.angles.asc.lon, 'Asc'], [C.angles.mc.lon, 'MC']]) {
    const [x1, y1] = pos(lon, 70), [x2, y2] = pos(lon, 196), [lx, ly] = pos(lon, 206);
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--terra)" stroke-width="1.6"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="10" fill="var(--terra)" font-family="Figtree" font-weight="600">${lab}</text>`;
  }
  const bodies = C.bodies.filter(b => R.timeKnown || b.name !== 'Moon' || R.moonSignStable).map(b => ({ ...b, d: b.lon })).sort((a, b) => a.lon - b.lon);
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i < bodies.length; i++) { const a = bodies[i], b = bodies[(i + 1) % bodies.length]; let gap = E.norm(b.d - a.d); if (gap < 9 && bodies.length > 1) b.d = a.d + 9; }
  const pts = {};
  for (const b of bodies) {
    const [tx, ty] = pos(b.d, 128), [mx, my] = pos(b.lon, 148), [ix, iy] = pos(b.lon, 141); pts[b.name] = pos(b.lon, 70);
    s += `<line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${ix.toFixed(1)}" y2="${iy.toFixed(1)}" stroke="var(--ink)" stroke-width="1.2"/>`;
    s += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="18" class="sym" fill="var(--ink)">${GLYPH[b.name]}︎</text>`;
    const [dx, dy] = pos(b.d, 108); s += `<text x="${dx.toFixed(1)}" y="${dy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="9" fill="var(--soft)" font-family="Figtree">${b.deg}°</text>`;
  }
  const col = { conjunction: null, opposition: 'var(--terra)', square: 'var(--terra)', trine: 'var(--clay)', sextile: 'var(--clay)' };
  for (const a of C.aspects) { if (!col[a.type] || !pts[a.a] || !pts[a.b]) continue; const [x1, y1] = pts[a.a], [x2, y2] = pts[a.b];
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col[a.type]}" stroke-width="${a.orb < 2 ? 1.4 : .8}" opacity=".85"/>`; }
  return s + '</svg>';
}

function bodygraph(H) {
  const P = { Head: [150, 38], Ajna: [150, 104], Throat: [150, 178], G: [150, 252], Heart: [212, 282], Spleen: [52, 330], Sacral: [150, 338], 'Solar Plexus': [248, 330], Root: [150, 414] };
  const pGates = new Set(H.personality.map(a => a.gate)), dGates = new Set(H.design.map(a => a.gate));
  const colorOf = gt => pGates.has(gt) && dGates.has(gt) ? 'both' : pGates.has(gt) ? 'var(--pers)' : dGates.has(gt) ? 'var(--design)' : null;
  const pairCount = {}, pairIdx = {};
  for (const [a, b] of E.CHANNELS) { const k = [E.GATE_CENTER[a], E.GATE_CENTER[b]].sort().join('|'); pairCount[k] = (pairCount[k] || 0) + 1; }
  let s = `<svg viewBox="0 0 300 450" role="img" aria-label="Human Design bodygraph">`, lines = '';
  for (const [a, b] of E.CHANNELS) {
    const ca = E.GATE_CENTER[a], cb = E.GATE_CENTER[b], k = [ca, cb].sort().join('|'); pairIdx[k] = (pairIdx[k] || 0) + 1;
    const [x1, y1] = P[ca], [x2, y2] = P[cb], len = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const o = (pairIdx[k] - (pairCount[k] + 1) / 2) * 7 * (ca < cb ? 1 : -1);
    const ax = x1 + nx * o, ay = y1 + ny * o, bx = x2 + nx * o, by = y2 + ny * o, mx = (ax + bx) / 2, my = (ay + by) / 2;
    lines += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>`;
    for (const [gt, sx, sy] of [[a, ax, ay], [b, bx, by]]) {
      const c = colorOf(gt); if (!c) continue;
      if (c === 'both') lines += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="var(--design)" stroke-width="5"/><line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="var(--pers)" stroke-width="5" stroke-dasharray="4 4"/>`;
      else lines += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="${c}" stroke-width="5"/>`;
    }
  }
  s += lines;
  const shape = (n, [x, y], def) => {
    const fill = def ? 'var(--clay)' : 'var(--paper)', st = `fill="${fill}" stroke="var(--ink)" stroke-width="1.3" stroke-linejoin="round"`;
    if (n === 'Head') return `<path d="M${x} ${y - 26}L${x + 28} ${y + 20}L${x - 28} ${y + 20}Z" ${st}/>`;
    if (n === 'Ajna') return `<path d="M${x - 28} ${y - 20}L${x + 28} ${y - 20}L${x} ${y + 26}Z" ${st}/>`;
    if (n === 'G') return `<path d="M${x} ${y - 32}L${x + 32} ${y}L${x} ${y + 32}L${x - 32} ${y}Z" ${st}/>`;
    if (n === 'Heart') return `<path d="M${x - 17} ${y + 13}L${x + 17} ${y + 13}L${x + 4} ${y - 17}Z" ${st}/>`;
    if (n === 'Spleen') return `<path d="M${x - 26} ${y - 30}L${x + 30} ${y}L${x - 26} ${y + 30}Z" ${st}/>`;
    if (n === 'Solar Plexus') return `<path d="M${x + 26} ${y - 30}L${x - 30} ${y}L${x + 26} ${y + 30}Z" ${st}/>`;
    return `<rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="9" ${st}/>`;
  };
  for (const c of H.centers) s += shape(c.name, P[c.name], c.defined);
  return s + '</svg>';
}

route();
}
