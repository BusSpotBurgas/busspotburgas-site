// Пресрещане, срещи на две коли, събуждане, връщане на времето, неизлезли коли.
// пътят на колата напред във времето: отсечки {sh, t[], s[], st[]}, втората е следващият ѝ курс по разписание
const track=(v,T)=>{const p=where(v,T),c=p&&course(v,p,T);if(!c?.sh)return null;const mk=(sh,A)=>{const o={sh,t:[],s:[],st:[]};for(const[t,s,id]of A){o.t.push(o.t.length?Math.max(t,o.t.at(-1)+1):t);o.s.push(s);o.st.push(id)}return o};
  const S=stopS(c.t.p),A=c.wait?[]:[[T,p.sh===c.sh?p.s:S[Math.max(0,c.next-1)],null]];for(let i=c.next;i<c.N;i++)if(!A.length||S[i]>=A.at(-1)[1])A.push([Math.max(T,c.pr[i]??c.sch[i]),S[i],c.st[i]]);const L=[mk(c.sh,A)],D=blockDay(c.t,T),d=D[D.findIndex(x=>x.id===c.t.id)+1];
  if(d){const b=baseOf(c.t,T),z=stopS(d.p),k=Math.max(0,(L[0].t.at(-1)??0)-(b+d.a));L.push(mk(d.p.sh,d.p.st.map((id,i)=>[b+d.a+d.p.c[i]+k,z[i],id])))}return L};
const onTrack=(L,t)=>{for(const o of L){const n=o.t.length;if(!n||t<o.t[0]||t>o.t[n-1])continue;let i=0;while(i<n-2&&o.t[i+1]<t)i++;const f=n<2?0:(t-o.t[i])/(o.t[i+1]-o.t[i]);return at(o.sh,n<2?o.s[0]:o.s[i]+(o.s[i+1]-o.s[i])*f)}return null};
// първото място, на което две коли се засичат в следващите 45 минути
const meetOf=(A,B,T)=>{let ap=false;const dist=t=>{const a=onTrack(A,t),b=onTrack(B,t);return a&&b?[Math.hypot(a[0]-b[0],a[1]-b[1]),a,b]:null};for(let t=T;t<T+2700;t+=12){const d=dist(t);if(!d)continue;if(d[0]>300)ap=true;if(!ap||d[0]>280)continue;let m=null;for(let k=t-12;k<=t+24;k+=2){const q=dist(k);if(q&&(!m||q[0]<m[1]))m=[k,...q]}if(m[1]<45)return{t:m[0],x:m[2][0],y:m[2][1],same:Math.cos(m[2][2]-m[3][2])>.2}}return null};
const nearStop=(x,y)=>{let b=null,d=1/0;for(const s of MAP.stops.values()){const q=Math.hypot(s.x-x,s.y-y);if(q<d&&s.lines.size){d=q;b=s}}return b};
// спирки, на които може да се стигне пеша преди колата; остават само тези, които спестяват ходене
const catchAt=(v,me,T)=>{const L=track(v,T)||[],o=[];L.forEach((l,k)=>l.st.forEach((id,i)=>{const s=id&&MAP.stops.get(id);if(!s)return;const w=Math.hypot(s.x-me.x,s.y-me.y)*WALK;if(w<=2400&&T+w+45<=l.t[i])o.push({s,w,t:l.t[i],next:k>0,sh:l.sh})}));o.sort((a,b)=>a.t-b.t);const r=[];for(const x of o)if(!r.length||x.w<r.at(-1).w-60)r.push(x);return r.slice(0,4)};
const walkS=s=>MAP.me?Math.hypot(s.x-MAP.me.x,s.y-MAP.me.y)*WALK:null;
const reach=(e,T,s)=>{const w=walkS(s);if(w==null||w>2700)return"";const d=Math.floor((e-T-w)/60);return `<span class="dt" style="--c:${e-T<w?DS.bad.c:d<2?DS.late.c:DS.ok.c}">${e-T<w?"няма да стигнеш":d<1?"тръгни сега":d>14?"имаш време":"тръгни до "+d+" мин"}</span>`};
const getMe=(ok,no)=>{if(!navigator.geolocation)return no("Няма достъп до мястото. Избери го на картата.");navigator.geolocation.getCurrentPosition(g=>{const x=toX(g.coords.longitude),y=toY(g.coords.latitude);if(Math.hypot(x,y)>4e4)return no("Не си в София. Избери място на картата.");MAP.me={x,y};ok()},()=>no("Няма достъп до мястото. Избери го на картата."),{timeout:9000,maximumAge:30000})};

// ---------- Събуди ме за слизане
let WK=null,wkCtx=null,wkLock=null,wkBeep=0;
const wkScreen=()=>navigator.wakeLock?.request("screen").then(l=>{WK||TW?wkLock=l:l.release()},()=>{});
document.addEventListener("visibilitychange",()=>{if((WK||TW)&&!document.hidden){wkScreen();wkTick();twTick()}});
const wkOff=()=>{clearInterval(WK?.iv);WK=null;MAP.wake=!!TW;if(!TW){wkLock?.release().catch(()=>{});wkLock=null}$("#wk")?.remove();document.body.classList.toggle("wk",!!TW)};
const wkSay=t=>{let b=$("#wk");if(!b){b=document.createElement("div");b.id="wk";b.innerHTML=`${ic("bell")}<p role="status"></p><button>Спри</button>`;b.querySelector("button").onclick=wkOff;document.body.append(b);document.body.classList.add("wk")}const p=b.querySelector("p");if(p.innerHTML!==t)p.innerHTML=t};
const beep=()=>{try{const t=wkCtx.currentTime;for(let i=0;i<3;i++){const o=wkCtx.createOscillator(),g=wkCtx.createGain();o.frequency.value=i%2?880:660;g.gain.setValueAtTime(.0001,t+i*.28);g.gain.exponentialRampToValueAtTime(.5,t+i*.28+.03);g.gain.exponentialRampToValueAtTime(.0001,t+i*.28+.25);o.connect(g).connect(wkCtx.destination);o.start(t+i*.28);o.stop(t+i*.28+.26)}}catch{}try{navigator.vibrate?.([400,150,400,150,400])}catch{}};
const alarm=(h,n,end)=>{document.querySelector(".alm")?.close();clearInterval(wkBeep);const d=document.createElement("dialog");d.className="alm";d.innerHTML=`${ic("bell")}<strong>${h}</strong><p>${esc(n)}</p><button class="btn">Разбрах</button>`;let k=0;beep();wkBeep=setInterval(()=>{if(++k>9)clearInterval(wkBeep);else beep()},2200);const iv=wkBeep;d.querySelector("button").onclick=()=>d.close();d.onclose=()=>{clearInterval(iv);d.remove();if(end)wkOff()};document.body.append(d);d.showModal()};
const stopsN=n=>n===1?"1 спирка":n+" спирки";
const wkTick=()=>{if(!WK)return;const T=nowT(),v=MAP.veh.get(WK.v),p=v&&where(v,T),c=p&&course(v,p,T);
  if(c&&c.t.id===WK.trip){const n=WK.i-c.next+1;WK.eta=c.pr[WK.i]??c.sch[WK.i];if(n<1){if(WK.lvl<2){WK.lvl=2;alarm("Твоята спирка",WK.n,true)}else wkOff();return}wkSay(`Слизаш на <b>${esc(WK.n)}</b><small>${n===1?"следващата спирка":"след "+stopsN(n)}, ${inMinS(WK.eta,T)}</small>`);if(n===1&&WK.lvl<2){WK.lvl=2;alarm("Слизаш на следващата",WK.n)}else if(n<=2&&WK.lvl<1){WK.lvl=1;alarm("Приготви се, слизаш след 2 спирки",WK.n)}return}
  if(c){if(WK.lvl<2)alarm("Курсът свърши",WK.n,true);else wkOff();return}
  if(WK.eta&&T>WK.eta+300){wkOff();return}wkSay(`Слизаш на <b>${esc(WK.n)}</b><small>Няма сигнал от колата${WK.eta?", очаква се в "+hm(WK.eta):""}</small>`);if(WK.eta&&WK.eta-T<120&&WK.lvl<2){WK.lvl=2;alarm("Наближаваш, гледай за спирката",WK.n)}};
const inMinS=(t,T)=>{const d=Math.round((t-T)/60);return d<1?"сега":"около "+d+" мин"};
const wkOn=(v,c,i)=>{if(WK)wkOff();try{wkCtx??=new(window.AudioContext||window.webkitAudioContext);wkCtx.resume()}catch{}const n=i-c.next+1;WK={v:v.id,trip:c.t.id,i,n:MAP.stops.get(c.st[i])?.n||"",lvl:n<=1?2:n<=2?1:0,eta:0};MAP.wake=true;WK.iv=setInterval(wkTick,2500);wkScreen();wkTick()};

// ---------- Върни времето: записите от деня
let DEN=null;
const loadDen=()=>DEN??=fetch("den.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(async d=>{const M=new Map;let k=0;for(const[id,...G]of d.v){for(const[trip,route,...q]of G){let t=d.t0,a=0,b=0;for(let i=0;i<q.length;i+=4){t+=q[i];a+=q[i+1];b+=q[i+2];feed(id,[t,a/1e5,b/1e5,q[i+3],trip,route,"",7],M)}}if(++k%25===0)await new Promise(r=>setTimeout(r))}return{segs:d.segs,M}}).catch(e=>{DEN=null;throw e});
const backLen=()=>MAP.back.segs.reduce((a,[x,y])=>a+y-x,0);
const backPos=t=>{let a=0;for(const[x,y]of MAP.back.segs){if(t<=y)return a+Math.max(0,t-x);a+=y-x}return a};
const backAt=o=>{for(const[x,y]of MAP.back.segs){if(o<=y-x)return x+o;o-=y-x}return MAP.back.segs.at(-1)[1]};
const backNow=()=>{const B=MAP.back;if(!B.play)return B.t;const o=backPos(B.t)+(performance.now()/1000-B.w)*B.k,n=backLen();if(o>=n){B.t=backAt(n);B.play=false;return B.t}return backAt(o)};
const backSet=o=>{const t=nowT();Object.assign(MAP.back,{t,w:performance.now()/1000},o)};
const backOn=async()=>{const d=await loadDen();if(MAP.back)return;const[x,y]=d.segs.at(-1);MAP.back={mode:MAP.mode,veh:MAP.veh,tu:K.tu,segs:d.segs,t:Math.max(x,y-600),w:performance.now()/1000,play:true,k:4};MAP.mode="back";MAP.veh=d.M;K.tu=new Map};
const backOff=()=>{const B=MAP.back;if(!B)return;MAP.back=null;MAP.mode=B.mode;MAP.veh=B.veh;K.tu=B.tu};
