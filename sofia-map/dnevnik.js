// Дневник на колата: по кои линии е карала последните две седмици.
// Файлът dnevnik.json се пълни от сайта на 15 минути и се чете чак когато някой отвори дневник.
const LOG={d:null,at:0,err:false,p:null};
const logDay=t=>YMD.format((t-14400)*1000); // денят тече от 4 до 4 ч., както в сайта
const loadLog=()=>{if(LOG.p||LOG.d&&Date.now()-LOG.at<6e5)return;
  LOG.p=(async()=>{try{const r=await fetch(HOST?.dataset.src?.replace(/[^/]+$/,"dnevnik.json")||"dnevnik.json",{signal:AbortSignal.timeout(9000)});
    // 400/404 = файлът още го няма, а не повреда
    if(r.ok){const j=await r.json();LOG.d=j&&typeof j==="object"?j:{}}else if(r.status===400||r.status===404)LOG.d={};else throw 0;LOG.err=false;LOG.at=Date.now()}catch{LOG.err=!LOG.d}LOG.p=null;MAP.repaint()})()};
const logName=(k,T)=>{const t=T-14400,w=new Date(k+"T12:00:00Z"),o={timeZone:"UTC"};
  return[k===YMD.format(t*1000)?"Днес":k===YMD.format((t-86400)*1000)?"Вчера":(x=>x[0].toUpperCase()+x.slice(1))(w.toLocaleDateString("bg-BG",{weekday:"long",...o})),w.toLocaleDateString("bg-BG",{day:"numeric",month:"long",...o})]};
const logHTML=(v,T)=>{
  if(!LOG.d)return LOG.err?`<p>Дневникът не се зареди.</p><div class="sb"><button class="btn q" data-q="log">Опитай пак</button></div>`:"<p>Зареждам дневника…</p>";
  const q=v.q.at(-1),seen=q&&logDay(q.ts),t0=logDay(T),days=[...new Set([t0,seen||t0,...Object.keys(LOG.d)])].filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)&&k<=t0).sort().reverse().slice(0,14),all={};
  const rows=days.map(k=>{const d=LOG.d[k],R=Object.entries(d?.l||{}).filter(([,a])=>a.includes(v.id)).map(([r])=>r);if(k===seen&&!R.includes(q.route))R.push(q.route); // последното, което картата сама е видяла
    const L=R.map(r=>MAP.lines.get(r)).filter(Boolean);for(const l of L)all[l.id]=(all[l.id]||0)+1;
    const[a,b]=logName(k,T);
    // „не е излизала“ само ако денят е гледан почти целия (поне 60 от 96 пъти)
    return`<li><span class="ld"><b>${a}</b><small>${b}</small></span>${L.length?`<span class="ll">${L.map(l=>`<button data-l="${l.id}" aria-label="${LT[l.t]} ${esc(l.n)}">${LTAG(l)}</button>`).join("")}</span>`:`<em>${k===t0?"засега не е видяна":d?.n>=60?"не е излизала":"няма данни"}</em>`}</li>`});
  const top=Object.entries(all).sort((a,b)=>b[1]-a[1])[0],old=days.at(-1);
  return(top&&top[1]>2?`<p>Най-често е на линия ${esc(MAP.lines.get(top[0]).n)}: ${top[1]} от ${days.length} дни.</p>`:"")+`<ul class="lg2">${rows.join("")}</ul>${days.length<14?`<p class="hint">Дневникът се пълни от ${logName(old,T)[1]}. Пази последните две седмици.</p>`:""}`};
