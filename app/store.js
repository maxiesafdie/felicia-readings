/* Storage. Two backends with one interface:
   - Supabase (config.js filled in): readings are saved for Felicia; she logs in with email + password.
   - Local (no config, e.g. the Claude preview): everything stays in this browser, and the dashboard runs in preview mode.
   Rows are mapped to the stage 1 Person shape: {id, first, last, date, time, place, createdAt, source, summary}. */
window.Store = (() => {
  'use strict';
  const cfg = window.SITE_CONFIG || {};
  const LS = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const MINE = 'felicia.mine.v1'; // {personId: deleteToken} for readings saved from this phone
  const mine = {
    all: () => LS.get(MINE, {}),
    token: id => mine.all()[id] || null,
    put(id, t) { const m = mine.all(); m[id] = t; LS.set(MINE, m); },
    drop(id) { const m = mine.all(); delete m[id]; LS.set(MINE, m); }
  };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const fromRow = r => ({ id: r.id, first: r.first_name, last: r.last_name || '', date: r.birth_date, time: r.birth_time || null, place: r.place,
    createdAt: r.created_at, source: r.source, summary: r.summary || {}, birthName: r.birth_name || null });
  const toRow = p => ({ first_name: p.first, last_name: p.last || '', birth_date: p.date, birth_time: p.time || null, place: p.place,
    summary: p.summary || {}, engine_version: p.engineVersion || null, ...(p.birthName ? { birth_name: p.birthName } : {}) });

  /* ---------- Supabase ---------- */
  function supa() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'felicia.auth' } });
    const ok = ({ data, error }) => { if (error) throw new Error(/fetch|network/i.test(error.message || '') ? 'no connection to the server' : (error.message || 'something went wrong')); return data; };
    return {
      mode: 'online',
      async submit(p) {
        const d = ok(await sb.rpc('submit_reading', { p: { first: p.first, last: p.last, birthName: p.birthName || '', date: p.date, time: p.time || '', place: p.place, summary: p.summary, engineVersion: p.engineVersion } }));
        mine.put(d.id, d.deleteToken); return d.id;
      },
      async updateMine(id, p) { const t = mine.token(id); if (!t) throw new Error('this phone can’t edit that reading');
        const done = ok(await sb.rpc('update_my_reading', { p_id: id, p_token: t, p: { first: p.first, last: p.last, birthName: p.birthName || '', date: p.date, time: p.time || '', place: p.place, summary: p.summary, engineVersion: p.engineVersion } }));
        if (!done) throw new Error('that reading isn’t saved anymore'); return true; },
      async deleteMine(id) { const t = mine.token(id); if (!t) return false; const done = ok(await sb.rpc('delete_my_reading', { p_id: id, p_token: t })); mine.drop(id); return done; },
      async session() {
        const { data } = await sb.auth.getSession(); const email = data.session?.user?.email; if (!email) return null;
        const role = ok(await sb.rpc('staff_role')); return role ? { email, role } : { email, role: null };
      },
      async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); return this.session(); },
      async signOut() { await sb.auth.signOut(); },
      async list() { return ok(await sb.from('people').select('*').order('created_at', { ascending: false }).limit(2000)).map(fromRow); },
      async get(id) { const r = ok(await sb.from('people').select('*').eq('id', id).maybeSingle()); return r ? fromRow(r) : null; },
      async add(p) { const r = ok(await sb.from('people').insert({ ...toRow(p), source: 'felicia' }).select().single()); return r.id; },
      async remove(id) { ok(await sb.from('people').delete().eq('id', id)); mine.drop(id); },
      async update(id, p, hadBirthName) { const row = toRow(p); if (!p.birthName && hadBirthName) row.birth_name = null; ok(await sb.from('people').update(row).eq('id', id)); },
      async note(id) { const r = ok(await sb.from('notes').select('body,updated_at').eq('person_id', id).maybeSingle()); return r ? { body: r.body, at: r.updated_at } : { body: '', at: null }; },
      async saveNote(id, body, by) { ok(await sb.from('notes').upsert({ person_id: id, body, updated_at: new Date().toISOString(), updated_by: by || null })); },
      async share(id) {
        const have = ok(await sb.from('shares').select('id').eq('person_id', id).maybeSingle()); if (have) return have.id;
        return ok(await sb.from('shares').insert({ person_id: id }).select('id').single()).id;
      },
      async unshare(id) { ok(await sb.from('shares').delete().eq('person_id', id)); },
      async shared(sid) { const d = ok(await sb.rpc('get_shared', { p_id: sid })); return d ? { id: 'shared', ...d } : null; },
      async groups() { return ok(await sb.from('groups').select('id,name,created_at,group_members(person_id)').order('created_at', { ascending: false })).map(g => ({ id: g.id, name: g.name, createdAt: g.created_at, ids: (g.group_members || []).map(m => m.person_id) })); },
      async saveGroup(name, ids) { const g = ok(await sb.from('groups').insert({ name }).select('id').single()); ok(await sb.from('group_members').insert(ids.map(person_id => ({ group_id: g.id, person_id })))); return g.id; },
      async deleteGroup(id) { ok(await sb.from('groups').delete().eq('id', id)); },
      async shareGroup(gid) {
        const have = ok(await sb.from('group_shares').select('id').eq('group_id', gid).maybeSingle()); if (have) return have.id;
        return ok(await sb.from('group_shares').insert({ group_id: gid }).select('id').single()).id;
      },
      async unshareGroup(gid) { ok(await sb.from('group_shares').delete().eq('group_id', gid)); },
      async sharedGroup(sid) { return ok(await sb.rpc('get_shared_group', { p_id: sid })) || null; }
    };
  }

  /* ---------- Local preview ---------- */
  function local() {
    const K = 'felicia.preview.v1', db = () => ({ groups: [], ...LS.get(K, { people: [], notes: {}, shares: {} }) }), save = d => LS.set(K, d);
    return {
      mode: 'local',
      async submit(p) { const d = db(), id = uuid(); d.people.unshift({ ...p, id, source: 'visitor', createdAt: new Date().toISOString() }); save(d); mine.put(id, 'local'); return id; },
      async deleteMine(id) { await this.remove(id); return true; },
      async updateMine(id, p) { await this.update(id, p); return true; },
      async session() { return { email: 'preview', role: 'owner', preview: true }; },
      async signIn() { return this.session(); }, async signOut() {},
      async list() { return db().people; },
      async get(id) { return db().people.find(p => p.id === id) || null; },
      async add(p) { const d = db(), id = uuid(); d.people.unshift({ ...p, id, source: 'felicia', createdAt: new Date().toISOString() }); save(d); return id; },
      async update(id, p) { const d = db(), i = d.people.findIndex(x => x.id === id); if (i < 0) throw new Error('That reading isn’t here'); d.people[i] = { ...d.people[i], ...p, id, birthName: p.birthName || null }; save(d); },
      async remove(id) { const d = db(); d.people = d.people.filter(p => p.id !== id); delete d.notes[id]; for (const [s, pid] of Object.entries(d.shares)) if (pid === id) delete d.shares[s]; save(d); mine.drop(id); },
      async note(id) { return db().notes[id] || { body: '', at: null }; },
      async saveNote(id, body) { const d = db(); d.notes[id] = { body, at: new Date().toISOString() }; save(d); },
      async share(id) { const d = db(), have = Object.keys(d.shares).find(s => d.shares[s] === id); if (have) return have; const s = uuid().replace(/-/g, ''); d.shares[s] = id; save(d); return s; },
      async unshare(id) { const d = db(); for (const [s, pid] of Object.entries(d.shares)) if (pid === id) delete d.shares[s]; save(d); },
      async groups() { const d = db(), have = new Set(d.people.map(p => p.id)); return d.groups.map(g => ({ ...g, ids: g.ids.filter(i => have.has(i)) })); },
      async saveGroup(name, ids) { const d = db(), id = uuid(); d.groups.unshift({ id, name, ids, createdAt: new Date().toISOString() }); save(d); return id; },
      async deleteGroup(id) { const d = db(); d.groups = d.groups.filter(g => g.id !== id); const gs = d.gshares || {}; for (const [k, v] of Object.entries(gs)) if (v === id) delete gs[k]; d.gshares = gs; save(d); },
      async shareGroup(gid) { const d = db(), gs = d.gshares || {}, have = Object.keys(gs).find(k => gs[k] === gid); if (have) return have; const k = uuid().replace(/-/g, ''); gs[k] = gid; d.gshares = gs; save(d); return k; },
      async unshareGroup(gid) { const d = db(), gs = d.gshares || {}; for (const [k, v] of Object.entries(gs)) if (v === gid) delete gs[k]; d.gshares = gs; save(d); },
      async sharedGroup(sid) { const d = db(), gid = (d.gshares || {})[sid], g = gid && d.groups.find(x => x.id === gid); if (!g) return null;
        return { name: g.name, members: g.ids.map(i => d.people.find(p => p.id === i)).filter(Boolean).map(p => ({ first: p.first, last: p.last, birthName: p.birthName || null, date: p.date, time: p.time, place: p.place })) }; },
      async shared(sid) { const d = db(), pid = d.shares[sid]; const p = pid && d.people.find(x => x.id === pid); return p ? { id: 'shared', first: p.first, last: p.last, birthName: p.birthName || null, date: p.date, time: p.time, place: p.place } : null; }
    };
  }

  const backend = cfg.supabaseUrl && cfg.supabaseKey && window.supabase ? supa() : local();
  return Object.assign(backend, { mineToken: mine.token });
})();
