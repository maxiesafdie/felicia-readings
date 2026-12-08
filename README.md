# Felicia's readings

Preview (Artifact, private until shared): https://claude.ai/artifact/94bAaXShV7UmCTZEMFkfzk  (slug 41496546-54db-4842-b059-aca9a8d04dc5)

## Layout
- `app/index.html`, `app/app.js`: intake flow (name, birthday, time with "I don't know", place autocomplete) and results (Chart, Design, This year, Sky now).
- `app/readings.js`: the written readings (original text): big three by sign, sign facets per planet, houses, aspects, Human Design types/authorities/profiles/centers/channels/all 64 gates, profection years and time lords, transits.
- `app/compose.js`: turns a chart into the personal text shown in the tap-to-read sheets (general first, then this person). Pure; tested by `tests/reading-text.js`.
- `app/store.js` + `app/config.js`: storage. With a Supabase URL and publishable key in config.js, visitor readings save for the reader; with them empty (the Claude preview) everything stays in the browser and the dashboard runs in preview mode.
- `app/supabase.min.js`: supabase-js 2.120.0 UMD, vendored.
- `app/meanings.js`: shorter general descriptions (planets, signs, houses, aspects, transits, HD types, authorities, profile lines, centers, definitions, channels). `info()` in app.js composes it per placement into the tap-to-read sheet.
- `app/engine.js`: pure chart engine (browser global `Engine`, or `require` in Node). Uses astronomy-engine 2.1.19 (`app/astronomy.browser.min.js`).
- `app/cities/*.json`: ~50k places (population 5,000+ plus capitals) from all-the-cities, with IANA time zones from tz-lookup, split by first letter and loaded on demand. Rebuild with `build/build-cities.js <outdir>`.
- `app/manifest.webmanifest`, icons: ready for home-screen install once hosted on a real domain (the Artifact viewer can't run service workers or installs).

## Conventions
Tropical zodiac, whole sign houses, true (osculating) node. Human Design design moment = Sun 88° of longitude before birth. Gate 41 starts at 302° (2° Aquarius). Birth time converted with the browser's tz database (Intl).

## Accuracy
- `tests/compare-swisseph.js` (needs `npm i sweph astronomy-engine`): 400 random moments 1920 to 2035. Max error vs Swiss Ephemeris: planets 2 to 19 arcsec, true node 34 arcsec, Asc 20 arcsec, MC 12 arcsec. 4 of 4,400 gate.line values differed (boundary cases).
- `tests/reference-charts.js`: Ra Uru Hu (Manifestor, Splenic, 5/1, LAX Clarion 51/57|61/62) and Obama (Asc 18°03' Aquarius, Sun 12°33' Leo, Moon 3°21' Gemini) pass.

## Stage 2: readings and the reader's dashboard
- Routes (hash): none = intake, `#felicia` = login/dashboard, `#p-<id>` = one person (share, delete), `#s-<id>` = shared reading link.
- Visitors see a consent line on the place step and can opt out. Saved readings can be deleted by the visitor (delete token kept on their phone) or by the reader.
- Login: Supabase email + password. Admins are listed by email in `staff` (role text, so roles can grow). Public signups should stay off.

## Database (Supabase)
- `supabase/setup.sql`: tables people, notes, shares, groups, group_members (stage 3), staff; row level security so only staff read anything; visitors only reach `submit_reading`, `delete_my_reading` and `get_shared`. Safe to re-run.
- `supabase/test-rules.sql`: checks the rules on a plain local Postgres with a stubbed `auth` schema.
- Charts are recomputed from the stored inputs, so no chart data is stored. `summary` (sun, moon, rising, type, profile) is kept only for the list and search.

## Hosting
GitHub Pages at https://maxiesafdie.github.io/felicia-readings/ . `.github/workflows/pages.yml` publishes `app/` on every push to `main`, so work on the `dev` branch and merge to `main` only to go live. Home-screen install works from the real domain (Safari > Share > Add to Home Screen).

## Tests
`npm i` then `npm test` (reference charts + 300 random written readings checked for template holes).

## Stage 3: group readings
- `app/group.js` (pure): pair synastry (Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Ascendant; orbs 7° Sun/Moon, 5° others, averaged) sorted into harmony (trine, sextile, most conjunctions) and friction (square, opposition, Saturn or Mars-Mars conjunctions), weighted by planet and tightness into 0-100 meters; five life areas; Sun element note; Human Design connections (electromagnetic, companionship, compromise, dominance, centers defined only together). Groups of 3+: element balance, type mix, centers the group defines together, every pair ranked.
- Dashboard: "Select for a group reading" → pick 2+ → `#together`; save as a named group → `#g-<id>` (groups, group_members tables).
- `tests/group-text.js` checks 200 random pairs for template holes.

## Numerology
`app/numerology.js` (pure, Pythagorean): life path (month, day, year reduced separately; masters 11/22/33 kept), birthday, expression, soul urge (Y is a vowel unless next to one), personality, maturity, personal year (birthday to birthday) and month, karmic debt 13/14/16/19. Name numbers use the name as entered. Numbers tab plus life path matches in group readings. Tests: `tests/numerology.js`.

## Database updates

If the database was set up before these changes, run each update once in Supabase SQL Editor (all are safe to run again):
- `supabase/update-4-group-share.sql`: share links for saved group readings (`#sg-<id>`).
- `supabase/update-3-visitor-edit.sql`: adds the full birth name column and lets visitors edit their own saved reading with the token stored on their phone. It includes update 2.

Staff can edit anyone from the person page (Edit details). Visitors see "Edit" by their birth details and "Edit my details" under the reading.
