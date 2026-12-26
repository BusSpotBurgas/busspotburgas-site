// Коли без линия: потокът показва само колите с курс, затова другите стоят сиви там, където са видени последно.
// Последните места идват от сайта (koli.json, обновява се на 15 минути) и от паметта на устройството.
const GREY="#66727d";MAP.show.park=store.get("sofia-park",true)!==false;
const getLast=async()=>{const u=HOST?.dataset.src?.replace(/[^/]+$/,"koli.json")||"koli.json",A=[store.get("sofia-koli",{})];
  try{const r=await fetch(u,{signal:AbortSignal.timeout(6000)});if(r.ok)A.push(await r.json())}catch{}
  return A};
const putLast=A=>{const t=Date.now()/1000,L={};for(const o of A)if(o&&typeof o==="object")for(const id in o){const x=o[id];if(/^[A-Z]+\d+$/.test(id)&&Array.isArray(x)&&x.slice(0,3).every(Number.isFinite)&&x[0]>t-14*86400&&x[0]<t+60&&!(L[id]?.[0]>=x[0]))L[id]=x}
  for(const id in L){const[ts,la,lo,r]=L[id],v=MAP.veh.get(id);if(!v)feed(id,[ts,la,lo,0,"",String(r||""),"",7])}};
const saveLast=()=>{if(MAP.mode!=="live"||MAP.back)return;const o={};for(const v of MAP.veh.values()){const q=v.q.at(-1);if(q)o[v.id]=[q.ts,+(LAT0-q.y/KY).toFixed(5),+(LON0+q.x/KX).toFixed(5),q.route]}store.set("sofia-koli",o)};
// сива е само кола, която липсва, докато другите пращат; при прекъсната връзка нищо не посивява
const parkOf=(v,T)=>{const q=v?.q.at(-1);return q&&MAP.mode==="live"&&!MAP.back&&MAP.top-q.ts>150&&!where(v,T)?{x:q.x,y:q.y,a:null,now:q,park:true}:null};
const parked=T=>{const o=[];if(MAP.mode==="live"&&!MAP.back)for(const v of MAP.veh.values()){const p=parkOf(v,T);if(p)o.push([v,p])}return o};
const parkHTML=(v,p,T)=>{const l=MAP.lines.get(p.now.route);return `<div class="pk"><b>Сега не е на линия</b><p>На картата е там, където е видяна последно ${agoDay(p.now.ts,T)}${l?`, когато караше ${l.t==="night"?"нощна линия":"линия"} ${esc(l.n)}`:""}. Може вече да е другаде, например в гаража.</p></div>`};
