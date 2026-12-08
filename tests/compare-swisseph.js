const E = require('../app/engine.js');
const s = require('sweph'); s.set_ephe_path('');
const F = s.constants.SEFLG_MOSEPH | s.constants.SEFLG_SPEED;
const ids = {Sun:0,Moon:1,Mercury:2,Venus:3,Mars:4,Jupiter:5,Saturn:6,Uranus:7,Neptune:8,Pluto:9,'North Node':11};
const diff=(a,b)=>{let d=Math.abs(a-b)%360; return d>180?360-d:d;};
const maxd={}, gateMismatch={n:0,tot:0};
let seed=1; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
for (let i=0;i<400;i++){
  const ms = Date.UTC(1920,0,1) + rnd()*(Date.UTC(2035,0,1)-Date.UTC(1920,0,1));
  const dt = new Date(ms);
  const jd = s.utc_to_jd(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate(),dt.getUTCHours(),dt.getUTCMinutes(),dt.getUTCSeconds()+dt.getUTCMilliseconds()/1000,1).data[1];
  for (const [n,id] of Object.entries(ids)){
    const ref = s.calc_ut(jd,id,F).data[0], mine=E.bodyLon(n,dt);
    const d=diff(ref,mine)*3600; maxd[n]=Math.max(maxd[n]||0,d);
    gateMismatch.tot++; const a=E.gateLine(ref),b=E.gateLine(mine); if(a.gate!==b.gate||a.line!==b.line) gateMismatch.n++;
  }
  const lat=-60+rnd()*120, lon=-180+rnd()*360;
  const h = s.houses(jd,lat,lon,'W').data.points; const an=E.angles(dt,lat,lon);
  maxd.Asc=Math.max(maxd.Asc||0,diff(h[0],an.asc)*3600); maxd.MC=Math.max(maxd.MC||0,diff(h[1],an.mc)*3600);
}
console.log('max error (arcseconds):', Object.fromEntries(Object.entries(maxd).map(([k,v])=>[k,v.toFixed(1)])));
console.log('gate/line mismatches:', gateMismatch);
