// Къде да застана, В коя кола съм, по-празната, последен курс, Ще съм там, табло, къде се бавят колите.

// ---------- 1. Къде да застана за снимки
// Събира спирките с едно име на едно място и брои кои коли ще минат оттам, докато имаш време.
const SPOT_WALK=2400;
const spotsFor=(me,mins,T,skip)=>{const end=T+mins*60,G=[],by=new Map;
  const groupOf=s=>{let g=by.get(s.id);if(g)return g;g=G.find(x=>x.n===s.n&&Math.hypot(x.x-s.x,x.y-s.y)<160);if(!g){g={n:s.n,x:s.x,y:s.y,ids:[],w:Math.hypot(s.x-me.x,s.y-me.y)*WALK,V:new Map};G.push(g)}g.ids.push(s.id);by.set(s.id,g);return g};
  for(const[v]of running()){if(!v.f||skip(v.f))continue;const L=track(v,T);if(!L)continue;for(const l of L)l.st.forEach((id,i)=>{const t=l.t[i];if(!id||t>end)return;const s=MAP.stops.get(id);if(!s||Math.hypot(s.x-me.x,s.y-me.y)*WALK>SPOT_WALK)return;const g=groupOf(s);if(t<T+g.w+30)return;const o=g.V.get(v);if(!o||t<o.t)g.V.set(v,{v,t,l:l.sh.line,h:l.sh.head,s})})}
  // от съседни места със същите коли остава по-доброто
  const R=G.filter(g=>g.V.size).sort((a,b)=>b.V.size-a.V.size||a.w-b.w),o=[];for(const g of R){if(o.length>=5)break;if(o.some(x=>Math.hypot(x.x-g.x,x.y-g.y)<250))continue;o.push(g)}
  for(const g of o)g.L=[...g.V.values()].sort((a,b)=>a.t-b.t);return o};

// ---------- 2. В коя кола съм
// F: места от телефона [t,x,y,точност]. Сравнява ги с пътя на всяка кола в същите секунди.
// На живо колите се обаждат с малко закъснение, затова броим само секундите, за които вече има данни.
const whichCar=(F,live)=>{const o=[];let far=0;for(const a of F)far=Math.max(far,Math.hypot(a[1]-F[0][1],a[2]-F[0][2]));
  for(const v of MAP.veh.values()){const q=v.q;if(!q.length)continue;const G=live?F.filter(f=>q.at(-1).ts>=f[0]-2):F,U=G.length>=3||!live?G:F.slice(-3);let s=0,n=0,mv=0;for(const[t,x,y]of U){const p=where(v,t);if(!p)continue;s+=Math.min(600,Math.hypot(p.x-x,p.y-y));n++;mv=Math.max(mv,Math.hypot(x-U[0][1],y-U[0][2]))}if(!n||n<U.length*.6)continue;const d=s/n;if(d<350)o.push({v,d,mv,ok:U===G})}
  o.sort((a,b)=>a.d-b.d);const a=o[0],b=o[1];
  // сигурно е само ако другите са ясно по-далеч и сме се преместили, или наоколо няма друга
  const sure=!!a&&a.ok&&a.d<70&&(!b||b.d>a.d*2.5+40)&&(a.mv>120||!b||b.d>250);return{L:o.slice(0,4),mv:far,sure}};

// ---------- 3. Чакай по-празната
const emptier=(o,T)=>{for(const a of o.slice(0,4)){if(!a[2])continue;const k=occ(a[2][1].now.oc).k;if(k<2||a[0]-T>900)continue;for(const b of o){if(b[0]<=a[0]||b[0]-a[0]>720||!b[2]||b[1].p.sh.line!==a[1].p.sh.line||b[1].p.sh.head!==a[1].p.sh.head)continue;const q=occ(b[2][1].now.oc).k;if(q>=0&&q<=k-2)return{a,b,w:Math.max(1,Math.round((b[0]-a[0])/60)),k:occ(a[2][1].now.oc).n.toLowerCase(),q:occ(b[2][1].now.oc).n.toLowerCase()}}}return null};

// ---------- 4. Последен курс
// денят на разписанието свършва към 4 сутринта, затова след полунощ гледаме вчерашния
const svcBase=T=>{const b=dayBase(T);return T-b<4*3600?dayBase(b-3600):b};
const lastAt=(s,T)=>{const b=svcBase(T),i=K.days.indexOf(YMD.format((b+43200)*1000).replaceAll("-","")),o=[];for(const l of s.lines){if(l.t==="metro")continue;let m=null;for(const t of K.route.get(l.id)||[]){if(i>=0&&!(t.m>>i&1)||!t.p.sh)continue;const k=t.p.st.lastIndexOf(s.id);if(k<0||k===t.p.st.length-1)continue;const x=b+t.a+t.p.c[k];if(!m||x>m.t)m={l,t:x,trip:t,h:t.p.sh.head,k}}if(m)o.push(m)}
  for(const m of o){const u=predOf(m.trip.id,T),n=m.trip.p.st.length;if(u&&m.k>=n-u.length)m.p=u[m.k-n+u.length]}return o.sort((a,b)=>a.t-b.t)};
const lastC=(s,T)=>{if(!s.lc||Math.abs(T-s.lc.T)>30)s.lc={T,L:lastAt(s,T)};return s.lc.L};
let LCW=store.get("sofia-last",[]);if(!Array.isArray(LCW))LCW=[];LCW=LCW.filter(x=>x&&typeof x.s==="string"&&typeof x.l==="string"&&Number.isFinite(x.t));
const lcKey=(s,m)=>x=>x.s===s.id&&x.l===m.l.id&&Math.abs(x.t-m.t)<60;
const lcToggle=(s,m)=>{const k=lcKey(s,m);if(LCW.some(k))LCW=LCW.filter(x=>!k(x));else{LCW.push({s:s.id,l:m.l.id,t:m.t});try{wkCtx??=new(window.AudioContext||window.webkitAudioContext);wkCtx.resume()}catch{}}store.set("sofia-last",LCW);lcWake()};
const lcWake=()=>{if(LCW.length)MAP.wake=true;else if(!WK&&!TW)MAP.wake=false};
const lcTick=()=>{if(!LCW.length||!K.ok||MAP.back)return;const T=nowT(),A=LCW.length;LCW=LCW.filter(x=>{const s=MAP.stops.get(x.s),l=MAP.lines.get(x.l);if(!s||!l||x.t<T-1800)return false;const m=lastAt(s,T).find(m=>lcKey(s,m)(x)),t=m?.p??x.t;if(t<T-30)return false;if(t-T>1200)return true;notify(`Последната ${l.n} е след ${Math.max(1,Math.round((t-T)/60))} мин`,`${s.n}, ${hm(t)}${m?" към "+m.h:""}. След нея днес няма друга.`);return false});if(A!==LCW.length)store.set("sofia-last",LCW);lcWake()};
setInterval(lcTick,15000);

// ---------- 5. Ще съм там в…
const shareX=async(x,u)=>{try{if(navigator.share)return await navigator.share({title:"busspotsofia",text:x,url:u})}catch(e){if(e.name==="AbortError")return}try{await navigator.clipboard.writeText(x+" "+u);notify("Копирано","Постави го в съобщение до приятел.",true)}catch{notify("Не стана","Телефонът не позволи споделянето.",true)}};
const rideHash=(v,c,i)=>`ride-${v.id}-${c.st[i]}-${c.t.id.replaceAll("-",".")}-${YMD.format((baseOf(c.t,nowT())+43200)*1000).slice(5).replace("-","")}`;
const rideOf=h=>{const m=h.match(/^ride-([A-Za-z0-9]+)-([A-Za-z0-9_]+)-([\w.]+)-(\d{4})$/);return m&&{v:m[1],s:m[2],trip:m[3].replaceAll(".","-"),d:m[4]}};
const rideNow=(r,T)=>{const v=MAP.veh.get(r.v),t=K.trips.get(r.trip),s=MAP.stops.get(r.s),i=t?t.p.st.lastIndexOf(r.s):-1;if(!t||!t.p.sh||!s||i<0||YMD.format((baseOf(t,T)+43200)*1000).slice(5).replace("-","")!==r.d)return{bad:true};const p=v&&where(v,T),c=p&&course(v,p,T);if(c&&c.t.id===r.trip){if(c.next>i)return{v,p,s,t,done:true};return{v,p,c,s,t,i,at:c.pr[i]??c.sch[i],left:i-c.next+1}}const b=baseOf(t,T),x=b+t.a+t.p.c[i];return{v,s,t,i,done:!!c||T>x+900,at:x,lost:true}};

// ---------- 6. Табло на цял екран
let BRD=null;
const boardOff=()=>{if(!BRD)return;const B=BRD;BRD=null;clearInterval(B.iv);document.removeEventListener("visibilitychange",B.vis);removeEventListener("resize",B.draw);B.lock?.release().catch(()=>{});if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});B.el.close?.();B.el.remove()};
const boardOn=s=>{boardOff();const el=document.createElement("dialog");el.id="brd";el.setAttribute("aria-label","Табло на "+s.n);el.innerHTML=`<header><div><strong>${esc(s.n)}</strong><small></small></div><time class="n"></time><button data-t aria-label="Смени светло и тъмно">${ic("sun")}</button><button data-x aria-label="Затвори таблото"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg></button></header><ul></ul><footer></footer>`;
  const B=BRD={el,s,was:""};B.draw=()=>{const T=nowT(),o=(MAP.arr?.(s,T)||[]),ul=el.querySelector("ul");el.querySelector("time").textContent=hm(T);el.querySelector("small").textContent="Спирка "+s.c+(MAP.mode==="live"?"":" · запис");
    const R=Math.max(68,Math.min(120,innerHeight/7)),n=Math.max(2,Math.floor((innerHeight-el.querySelector("header").offsetHeight-50)/R));el.style.setProperty("--r",R+"px");
    const h=o.slice(0,n).map(([e,t,w,d])=>{const m=Math.round((e-T)/60),l=t.p.sh.line;return `<li>${LTAG(l)}<span><b>${esc(t.p.sh.head)}</b><small>${w?dk(d)==="ok"?"навреме":d<0?"подранява "+mins(d)+" мин":"закъснява "+mins(d)+" мин":"по разписание"}</small></span><em class="n">${m<1?"сега":`${m}<i>мин</i>`}</em></li>`}).join("")||"<li><span><b>През следващия час нищо не спира тук</b></span></li>";if(h!==B.was)ul.innerHTML=B.was=h;
    const L=lastAt(s,T).filter(m=>(m.p??m.t)>T&&(m.p??m.t)-T<5400)[0];el.querySelector("footer").textContent=L?`Последна ${L.l.n} в ${hm(L.p??L.t)}`:""};
  B.keep=()=>navigator.wakeLock?.request("screen").then(l=>{BRD===B?B.lock=l:l.release()},()=>{});B.vis=()=>{if(!document.hidden)B.keep()};
  el.onclick=e=>{const b=e.target.closest("button");if(!b)return;if("x"in b.dataset)boardOff();else el.classList.toggle("alt")};el.oncancel=e=>{e.preventDefault();boardOff()};
  document.body.append(el);const op=()=>{if(BRD===B&&!el.open){el.showModal();B.draw()}},fs=document.documentElement.requestFullscreen?.();fs?fs.then(op,op):op();document.addEventListener("visibilitychange",B.vis);addEventListener("resize",B.draw);B.keep();B.iv=setInterval(B.draw,1000)};
document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement&&BRD?.fs)boardOff();else if(BRD)BRD.fs=!!document.fullscreenElement});

// ---------- 8. Къде се бавят колите
// времето между две съседни спирки по истинското движение; първата и последната отсечка не се броят (там колите чакат)
const slowOf=M=>{const S=new Map;for(const v of M.values()){const q=v.q;let a=0;while(a<q.length){let b=a;while(b+1<q.length&&q[b+1].trip===q[a].trip&&q[b+1].sh===q[a].sh)b++;const t=K.trips.get(q[a].trip),sh=q[a].sh;if(t&&sh&&t.p.sh===sh&&b>a){const Z=stopS(t.p),N=Z.length,X=new Array(N).fill(null);
  let far=q[a].s;for(let i=a;i<b;i++){const s0=Math.max(far,q[i].s),s1=Math.max(s0,q[i+1].s),dt=q[i+1].ts-q[i].ts;if(dt<=70&&s1-s0<1400)for(let j=0;j<N;j++)if(Z[j]>=s0&&Z[j]<s1)X[j]=q[i].ts+dt*(Z[j]-s0)/(s1-s0);if(dt>70)X.fill(null);far=s1;for(let j=1;j<N-2;j++)if(X[j]!=null&&X[j+1]!=null){const L=Z[j+1]-Z[j],d=X[j+1]-X[j];if(L>120&&d>5&&d<1500&&L/d<25){const k=t.p.st[j]+">"+t.p.st[j+1];let o=S.get(k);if(!o)S.set(k,o={a:t.p.st[j],b:t.p.st[j+1],r:sh.line.id+"|"+sh.id,s0:Z[j],s1:Z[j+1],n:0,d:0,L,x:0,V:new Set});o.n++;o.d+=d;o.x+=d-(t.p.c[j+1]-t.p.c[j]);o.V.add(v.id)}X[j]=null}}}a=b+1}}return S};
let SLOW=null;
const SL=[[12,"#c4262e","под 12 км/ч"],[16,"#d9641e","12–16"],[22,"#e8a317","16–22"],[1e9,"#1d8449","над 22"]],slCol=k=>SL.find(x=>k<x[0])[1];
const loadSlow=()=>SLOW??=fetch("bavno.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>({when:d.when,L:d.L.map(([a,b,r,s0,s1,n,k,x])=>{const sh=MAP.shapes.get(r);if(!sh)return null;const P=[...at(sh,s0).slice(0,2)];for(let i=0;i<sh.L.length;i++)if(sh.L[i]>s0&&sh.L[i]<s1)P.push(sh.P[i*2],sh.P[i*2+1]);P.push(...at(sh,s1).slice(0,2));return{a:MAP.stops.get(a),b:MAP.stops.get(b),P,n,k,x}}).filter(x=>x?.a&&x.b)})).catch(e=>{SLOW=null;throw e});

// ---------- Обиколка с няколко места
// Най-ранното пристигане от A до B, ако тръгнеш в t (по разписание или пеша).
const earliest=(A,B,t,kinds)=>{const d=Math.hypot(A.x-B.x,A.y-B.y)*WALK;let e=d<1800?t+d:1/0;for(const j of raptor(A,B,t,kinds))if(j.e<e)e=j.e;return e};
// Пробва всички подредби: за всяка група посетени места пази най-ранното пристигане в последното от тях.
const tourOrder=(A,P,back,stay,t0,kinds)=>{rtBuild();const n=P.length,F=1<<n,D=Array.from({length:F},()=>Array(n).fill(1/0)),R=Array.from({length:F},()=>Array(n).fill(-1));for(let i=0;i<n;i++)D[1<<i][i]=earliest(A,P[i],t0,kinds);
  for(let m=1;m<F;m++)for(let i=0;i<n;i++){const e=D[m][i];if(e===1/0)continue;for(let k=0;k<n;k++){if(m>>k&1)continue;const x=earliest(P[i],P[k],e+stay,kinds),q=m|1<<k;if(x<D[q][k]){D[q][k]=x;R[q][k]=i}}}
  let bi=-1,be=1/0;for(let i=0;i<n;i++){const e=D[F-1][i];if(e===1/0)continue;const x=back?earliest(P[i],A,e+stay,kinds):e;if(x<be){be=x;bi=i}}if(bi<0)return null;const o=[];for(let m=F-1,i=bi;i>=0;){o.unshift(i);const p=R[m][i];m&=~(1<<i);i=p}return{o,e:be}};
const tourEnd=(A,P,o,back,stay,t0,kinds)=>{let t=t0,a=A;const Q=o.map(i=>P[i]);if(back)Q.push(A);Q.forEach((p,i)=>{t=earliest(a,p,t+(i?stay:0),kinds);a=p});return t};
// за минута-две по-рано не си струва да се прекачваш още веднъж
const cost=j=>j.e+j.n*180;
const tourLegs=(A,P,o,back,stay,t0,kinds)=>{const L=[];let t=t0,a=A;const Q=o.map(i=>P[i]);if(back)Q.push(A);for(const[i,p]of Q.entries()){const j=plan(a,p,t+(i?stay:0),kinds).sort((x,y)=>cost(x)-cost(y)||y.s-x.s)[0];if(!j)return null;L.push({j:{...j},to:p});t=j.e;a=p}return L};
const TR={P:[],stay:900,back:false,mine:false,res:null,err:"",busy:false,open:-1};

// ---------- По-добра спирка наблизо
// Сравнява кога стигаш до същите следващи спирки, ако чакаш тук и ако отидеш пеша до съседна.
const SPT=t=>t.p.sh.line.id+"|"+t.p.sh.head;
const betterStops=(s,T)=>{if(s.bt&&Math.abs(T-s.bt.T)<20)return s.bt.L;const own=new Map,byN=new Map;
  const put=(id,e,t)=>{const o=own.get(id);if(!o||e<o.e){const r={e,t};own.set(id,r);const p=MAP.stops.get(id);if(p){const q=byN.get(p.n)||[];q.push([p,r]);byN.set(p.n,q)}}};
  const O=(MAP.arr?.(s,T)||[]).filter(a=>a[0]>T+20);for(const[e,t]of O){const k=t.p.st.lastIndexOf(s.id);for(let j=k+1;j<t.p.st.length;j++)put(t.p.st[j],e+t.p.c[j]-t.p.c[k],t)}
  const best=p=>{let b=own.get(p.id);for(const[q,r]of byN.get(p.n)||[])if((!b||r.e<b.e)&&Math.hypot(q.x-p.x,q.y-p.y)<200)b=r;return b},R=[];
  if(own.size)for(const n of MAP.stops.values()){if(n===s||!n.lines.size)continue;const w=Math.hypot(n.x-s.x,n.y-s.y)*WALK;if(w>420)continue;
    for(const[e,t,v]of MAP.arr(n,T)){if(e<T+w+45||e>T+1500)continue;const k=t.p.st.lastIndexOf(n.id),G=[];for(let j=k+1;j<t.p.st.length;j++){const p=MAP.stops.get(t.p.st[j]);if(!p)continue;const b=best(p),x=e+t.p.c[j]-t.p.c[k];if(!b||b.t===t||T+Math.hypot(p.x-s.x,p.y-s.y)*WALK<x+60)continue;if(b.e-x>=240)G.push({p,g:b.e-x,x})}
      if(G.length>1)R.push({n,w,e,t,v,G,g:G.map(x=>x.g).sort((a,b)=>a-b)[G.length>>1]})}}
  R.sort((a,b)=>b.g*Math.min(6,b.G.length)-a.g*Math.min(6,a.G.length)||a.e-b.e);const L=[],seen=new Set;for(const r of R){const k=SPT(r.t);if(seen.has(k))continue;seen.add(k);L.push(r);if(L.length>3)break}s.bt={T,L};return L};

// ---------- Навес, пейка, осветление (OpenStreetMap). nv: "101" = навес, пейка, свети; 2 = не се знае
const amen=s=>{const[a,b,c]=s.nv||"222",o=[];if(a==="1")o.push("навес");else if(a==="0")o.push("без навес");if(b==="1")o.push("пейка");if(c==="1"&&MODE!=="easy"&&innerWidth>=900)o.push("осветена");return o.join(", ")};
const dryStop=s=>{if(s.nv?.[0]!=="0")return null;if(s.dry!==undefined)return s.dry;let b=null,d=330;for(const p of MAP.stops.values()){if(p.nv?.[0]!=="1")continue;const q=Math.hypot(p.x-s.x,p.y-s.y);if(q<d){d=q;b={p,w:q*WALK}}}return s.dry=b};
const loadNaves=()=>fetch("naves.json").then(r=>r.json()).then(o=>{for(const id in o){const s=MAP.stops.get(id);if(s)s.nv=o[id]}}).catch(()=>{});

// ---------- Какво има отвън
let MST=null;
const loadMesta=()=>MST??=fetch("mesta.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>d.map(([n,k,d,y,r,P])=>{let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;for(let i=0;i<P.length;i+=2){x0=Math.min(x0,P[i]);x1=Math.max(x1,P[i]);y0=Math.min(y0,P[i+1]);y1=Math.max(y1,P[i+1])}return{n,k,d,y,r,P,b:[x0,y0,x1,y1]}})).catch(e=>{MST=null;throw e});
// за всяко място: къде по линията е най-близо и от коя страна (само каквото е до самата улица)
const outOf=(sh,M)=>{if(sh.out)return sh.out;const N=[],E=sh.L.at(-1),B=[1/0,1/0,-1/0,-1/0];for(let s=0;s<=E;s+=12){const p=at(sh,s);N.push([s,...p]);B[0]=Math.min(B[0],p[0]);B[1]=Math.min(B[1],p[1]);B[2]=Math.max(B[2],p[0]);B[3]=Math.max(B[3],p[1])}const o=[];
  for(const m of M){const lim=m.k==="p"?45:m.r+45;if(m.b[0]-lim>B[2]||m.b[2]+lim<B[0]||m.b[1]-lim>B[3]||m.b[3]+lim<B[1])continue;const wide=m.k==="park"||m.k==="st";let b=null;
    for(const[s,x,y,a]of N){if(x<m.b[0]-lim||x>m.b[2]+lim||y<m.b[1]-lim||y>m.b[3]+lim)continue;let d=lim,q=-1;for(let i=0;i<m.P.length;i+=2){const z=Math.hypot(m.P[i]-x,m.P[i+1]-y);if(z<d){d=z;q=i}}if(q<0)continue;if(!b||d<b.d&&(!wide||s-b.s<150)){const vx=m.P[q]-x,vy=m.P[q+1]-y;b={m,s:b&&wide?b.s:s,d,side:Math.cos(a)*vy-Math.sin(a)*vx>0?1:-1,x:m.P[q],y:m.P[q+1]}}}
    if(b)o.push(b)}
  return sh.out=o.sort((a,b)=>a.s-b.s)};
const outAhead=(v,T,M)=>{const p=where(v,T),c=p&&course(v,p,T);if(!c?.sh||p.sh!==c.sh)return null;const S=stopS(c.t.p),tm=i=>c.pr[i]??c.sch[i],o=[];for(const x of outOf(c.sh,M)){if(x.s<p.s-25)continue;let j=c.next;while(j<c.N-1&&S[j]<x.s)j++;const a=j===c.next?[p.s,Math.max(T,c.wait?tm(0):T)]:[S[j-1],tm(j-1)],z=Math.max(1,S[j]-a[0]),e=a[1]+Math.max(0,tm(j)-a[1])*Math.max(0,Math.min(1,(x.s-a[0])/z));o.push({...x,e:Math.max(T,e),m2:x.s-p.s})}return o};

// ---------- Да съм там в …
// Най-късното тръгване, с което пак стигаш до X. По-късно тръгване никога не стига по-рано, затова се търси с деление.
const planBy=(A,B,X,kinds)=>{rtBuild();const f=t=>earliest(A,B,t,kinds)<=X;let a=X-5*3600,z=X;if(!f(a))return[];while(z-a>20){const m=(a+z)/2;f(m)?a=m:z=m}
  const o=[],d=Math.hypot(A.x-B.x,A.y-B.y)*WALK;for(const q of[0,300,720,1320,2100])for(const j of raptor(A,B,a-q,kinds))if(j.n&&j.e<=X&&!o.some(x=>x.key===j.key))o.push(j);
  let R=o.filter(j=>!o.some(x=>x!==j&&x.s>=j.s&&x.e<=j.e&&x.n<=j.n&&(x.s>j.s||x.e<j.e||x.n<j.n)));if(d<900)R=R.filter(j=>X-j.s<d);if(d<1800)R.push({L:[{w:d,a:A,z:B}],s:X-d,e:X,n:0,w:d,key:"w"});return R.sort((x,y)=>y.s-x.s||x.e-y.e||x.n-y.n).slice(0,5)};

// ---------- Къде ще е колата в …: по курсовете ѝ за деня
const blockAt=(v,T,X)=>{const p=where(v,T),id=p?.now.trip??v.q.at(-1)?.trip,t=K.trips.get(id);if(!t)return null;const c=p&&course(v,p,T),b=baseOf(t,T),day=blockDay(t,T);let prev=null;
  for(const d of day){const cur=c&&c.t.id===d.id,tm=d.p.c.map((x,i)=>cur&&c.pr[i]!=null?c.pr[i]:b+d.a+x),N=tm.length,S=stopS(d.p),sh=d.p.sh;
    if(X<tm[0])return{k:!prev?"before":tm[0]-prev.end>4500?"gap":"wait",d,tm,j:0,sh,s:S[0],prev};
    if(X<=tm[N-1]){let j=0;while(j<N-2&&tm[j+1]<=X)j++;const f=Math.max(0,Math.min(1,(X-tm[j])/Math.max(1,tm[j+1]-tm[j])));return{k:"run",d,tm,j:j+1,sh,s:S[j]+(S[j+1]-S[j])*f}}prev={d,end:tm[N-1]}}
  return prev&&{k:"after",prev}};

// ---------- Къде изгуби време колата: закъснението на всяка спирка от един курс
const delaysOf=(c,T)=>c.st.map((id,i)=>{const a=c.ac[i],p=a==null&&i>=c.next?c.pr[i]:null,x=a??p;return x==null?null:{i,id,d:x-c.sch[i],t:x,past:a!=null}});
const lostOf=(c,T)=>{const D=delaysOf(c,T),A=D.filter(x=>x?.past),G=[];for(let k=1;k<A.length;k++){const a=A[k-1],b=A[k];if(b.i-a.i>3)continue;const x=b.d-a.d,l=G.at(-1);if(l&&l.b===a&&x*l.x>0){l.b=b;l.x+=x}else G.push({a,b,x})}return{D,A,lost:G.filter(g=>g.x>=75).sort((a,b)=>b.x-a.x).slice(0,3),won:G.filter(g=>g.x<=-75).sort((a,b)=>a.x-b.x)[0]}};

// ---------- Промени: съобщенията на общината
// крайната дата е от текста; в данните на общината често стои друга
const alEnd=a=>{const m=a.t.match(/до\s+(?:\d\d:\d\d\s+ч\S*\s+на\s+)?(\d\d)\.(\d\d)\.(\d{4})/);return m?[+m[3],+m[2]-1,+m[1]]:null};
const alZ=a=>{const e=alEnd(a);return e?Date.UTC(...e)/1000+72000:a.z};
const alNow=T=>K.al.filter(a=>!(a.a>T+7*86400)&&!(alZ(a)&&alZ(a)<T));
const alLines=a=>{const L=new Set(a.r.map(id=>MAP.lines.get(id)).filter(Boolean));if(/^Преместена/.test(alTitle(a)))for(const m of a.t.matchAll(/(автобусн|трамвайн|тролейбусн)\S* лини\S+ № ([\d, и]+)/gi)){const k={а:"bus",т:0}[m[1][0].toLowerCase()]||(/^трам/i.test(m[1])?"tram":"trolley"),N=new Set(m[2].match(/\d+/g));for(const l of MAP.lines.values())if((l.t===k||k==="bus"&&l.t==="trolley"&&+l.n>20)&&N.has(l.n))L.add(l)}return[...L].filter((l,i,A)=>A.findIndex(x=>x.t===l.t&&x.n===l.n)===i).sort((x,y)=>x.t.localeCompare(y.t)||x.n-y.n)};
const alStops=a=>a.S??=(()=>{const C=new Set;for(const m of a.t.matchAll(/код(?:ове)?\s+(\d{4})(?:\s*(?:и|,)\s*(\d{4}))?|^(\d{4})\s+„/gmu))for(const x of m.slice(1))if(x)C.add(x);const o=[];for(const s of MAP.stops.values())if(C.has(s.c)&&!o.some(x=>x.c===s.c))o.push(s);return o})();
const alTitle=a=>{const n=a.t.match(/спирка с код \d{4} „([^“”"]+)[“”"]/)?.[1];if(/изместв/.test(a.t)&&n&&!/организация на движение/.test(a.t))return"Преместена спирка „"+n+"“";if(/скъсяв/.test(a.t)&&!/организация/.test(a.t))return"По-къс маршрут";return/организация на движение|ще се движ/.test(a.t)?"Променен маршрут":/закрива/.test(a.t)?"Закрита спирка":"Съобщение"};
const alTxt=h=>h.replace(/<br\s*\/?>|<\/(?:p|li|div)>/gi,"\n").replace(/<[^>]*>/g,"").replace(/&nbsp;/g," ").replace(/&quot;/g,"\"").replace(/&bdquo;/g,"„").replace(/&[lr]dquo;/g,"“").replace(/&ndash;/g,"–").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&").replace(/[ \t\u00a0]+/g," ").replace(/ ?\n ?/g,"\n").replace(/\n+/g,"\n").trim();
const pbAlerts=u8=>{const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),td=new TextDecoder,rd=pbRead(u8,dv),s=x=>x?td.decode(u8.subarray(...x)):"",o=[];for(const e of rd(0,u8.length)[2]||[]){const E=rd(...e);if(!E[5])continue;const A=rd(...E[5][0]),P=A[1]?rd(...A[1][0]):{},tx=f=>{const L=(A[f]&&rd(...A[f][0])[1]||[]).map(x=>rd(...x));return s((L.find(x=>/^bg/i.test(s(x[2]?.[0])))||L[0])?.[1]?.[0])};o.push({r:[...new Set((A[5]||[]).map(x=>s(rd(...x)[2]?.[0])).filter(Boolean))],a:P[1]?.[0]||0,z:P[2]?.[0]||0,t:alTxt(tx(11)||tx(10))})}const M=new Map;for(const a of o){if(!a.t)continue;const k=a.t+a.a+a.z,m=M.get(k);m?m.r.push(...a.r.filter(x=>!m.r.includes(x))):M.set(k,a)}return[...M.values()]};
const loadAl=async()=>{const r=await fetch("https://gtfs.sofiatraffic.bg/api/v1/alerts",{signal:AbortSignal.timeout(15000),cache:"no-store"});if(!r.ok)throw 0;const L=pbAlerts(new Uint8Array(await r.arrayBuffer())).filter(a=>a.t);if(L.length){K.al=L;K.alLive=true}};
