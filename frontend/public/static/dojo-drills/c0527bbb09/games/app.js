// Deep Visualization: a real game, one move at a time, on an empty board. At a turning point the player finds the winning move.
const $=id=>document.getElementById(id),F="abcdefgh",COLOR={w:"White",b:"Black"},RANGE=["5–8","9–12","13–17","18–22","23–28","29–36"];
const kept={},store={get(k,d){if(k in kept)return kept[k];try{const v=localStorage.getItem("follow-game:"+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){kept[k]=v;try{localStorage.setItem("follow-game:"+k,JSON.stringify(v))}catch(e){}}};
const img=p=>`background-image:url(${PIECE_IMG[p.color+p.type.toUpperCase()]})`,calm=matchMedia("(prefers-reduced-motion:reduce)");
// ---- sound
let muted=store.get("muted",false),AC;
function tone(f,at,len,v,type="sine"){const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+at;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+len)}
// Starting sound can hold up the page for a moment. With a mouse that would be felt on the first press, so it is done ahead, soon after the page opens.
if(!muted&&matchMedia("(hover:hover)").matches)setTimeout(()=>{try{AC=AC||new (window.AudioContext||window.webkitAudioContext)()}catch(e){}},400);
function sound(k){if(muted)return;try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume();if(k==="move")tone(260,0,.06,.16,"triangle");else if(k==="no")tone(170,0,.16,.14,"triangle");else{tone(784,0,.28,.1);tone(1175,.08,.36,.09)}}catch(e){}}
function showMute(){$("mute").setAttribute("aria-pressed",muted);$("mute").innerHTML=`<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>${muted?'<path d="m16 9.500 5 5M21 9.500l-5 5"/>':'<path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`}
$("mute").addEventListener("click",()=>{muted=!muted;store.set("muted",muted);showMute();tell({muted})});
// ---- the clock: from "I'm ready" to the answer. It stops while the page is hidden.
const time=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")},ran=()=>R.used+(R.t0?performance.now()-R.t0:0);
function clock(on){if(!R||R.tut)return;if(on&&!R.t0)R.t0=performance.now();else if(!on&&R.t0){const d=performance.now()-R.t0;R.used+=d;R.t0=0;const T=total();T.ms+=d;store.set("total",T)}}
setInterval(()=>{const c=$("clock");if(c&&R?.t0)c.textContent=time(ran())},200);
addEventListener("pagehide",()=>clock(false));
document.addEventListener("visibilitychange",()=>{if(R&&(R.at==="walk"||R.at==="ask"))clock(!document.hidden)});
// ---- what is saved. done: {game: [3 first try without seeing the board | 2 with a second try or a look | 1 not solved, moves followed, ms]}, the best result of each game and its fastest time.
const key=g=>[g[0],g[1],g[2],g[5]].join("|"),done=()=>store.get("done",{}),deep=g=>(g[5]>>1)+1,LAST=GAMES.length-1;
// total: every game played, also the same one again. ms: all the time on the clock, left games too. by level: [played, first try, solved]. pace: [ms, moves] of the solved ones. log: the last 500, [when, level, game, result, ms].
const LEVEL={};GAMES.forEach((A,l)=>A.forEach(g=>LEVEL[key(g)]=[l,g]));
function total(){const o=store.get("total",null);if(o)return o;const T={ms:0,by:{},pace:[0,0]};// first time: from the best results saved before this was counted
  for(const [k,x] of Object.entries(done()))if(LEVEL[k])count(T,LEVEL[k][0],x[0],x[2]||0,x[1]),T.ms+=x[2]||0;return T}
function count(T,l,r,ms,moves){const b=T.by[l]=T.by[l]||[0,0,0];b[0]++;if(r===3)b[1]++;if(r>1){b[2]++;if(ms){T.pace[0]+=ms;T.pace[1]+=moves}}}
let lv=Math.min(LAST,store.get("level",0)),R=null;
const nextIn=(l,after=-1)=>{const D=done(),A=GAMES[l],order=A.map((_,i)=>(after+1+i)%A.length);return order.find(i=>!D[key(A[i])])??-1};
function begin(l,i){const g=GAMES[l][i],c=new Chess(),mv=[],fens=[c.fen()];g[4].split(" ").forEach((s,k)=>{const m=c.move(s);mv.push({san:m.san,u:m.from+m.to,p:m.promotion,c:m.color,n:(k>>1)+1});fens.push(c.fen())});
  R={l,i,g,mv,fens,q:g[5],me:g[5]%2?"b":"w",ply:0,far:0,at:"ready",sel:null,wrong:0,seen:false,tour:null,used:0,t0:0};lv=l;store.set("level",l);view("play");draw();show()}
// The guided first game, four moves long: 1.e4 e5 2.Qh5 Ke7, and the queen mates on e5. Not counted anywhere. An arrow shows each move to picture; the board stays empty.
const FIRST=["","","","","e4 e5 Qh5 Ke7 Qxe5",4,1],PICTURE=["The white pawn goes from e2 to e4","Black’s pawn goes from e7 to e5","The queen flies from d1 to h5","Black’s king steps from e8 to e7"];
function teach(){const c=new Chess(),mv=[],fens=[c.fen()];FIRST[4].split(" ").forEach((s,k)=>{const m=c.move(s);mv.push({san:m.san,u:m.from+m.to,c:m.color,n:(k>>1)+1});fens.push(c.fen())});
  R={tut:1,l:lv,g:FIRST,mv,fens,q:4,me:"w",ply:0,at:"ready",sel:null,wrong:0,seen:false,tour:null,used:0,t0:0};view("play");draw();show()}
function arrow(u){const at=q=>[F.indexOf(q[0])+.5,8.5-+q[1]],[x,y]=at(u.slice(0,2)),[X,Y]=at(u.slice(2,4)),l=Math.hypot(X-x,Y-y),a=(X-x)/l,b=(Y-y)/l,p=(t,n)=>`${(X-a*t-b*n).toFixed(2)} ${(Y-b*t+a*n).toFixed(2)}`;
  $("board").insertAdjacentHTML("beforeend",`<svg id="arrow" viewBox="0 0 8 8" aria-hidden="true"><g fill="#ffce40" stroke="#ffce40" opacity=".92"><path d="M${x} ${y}L${X-a*.4} ${Y-b*.4}" stroke-width=".17" stroke-linecap="round"/><path d="M${p(.05,0)}L${p(.48,.25)}L${p(.48,-.25)}z" stroke="none"/></g></svg>`)}
function guide(){$("arrow")?.remove();for(const e of $("board").querySelectorAll(".guide"))e.classList.remove("guide");if(!R?.tut)return;if(R.at==="walk")arrow(R.mv[R.ply-1].u);else if(R.at==="ask")el(R.sel==="h5"?"e5":"h5").classList.add("guide")}
function lesson(){const m=R.mv[R.ply-1],at=R.at;$("bar").hidden=at==="over";$("bar").firstElementChild.style.width=R.ply/R.q*100+"%";
  if(at==="ready")ask("","Follow a game on an empty board","Picture every move in your head","");
  else if(at==="walk")ask("move",num(m),PICTURE[R.ply-1],m.c,"");
  else if(at==="ask")ask("","White to play and win","Your queen is on h5. Tap h5, then e5.","w","");
  $("prev").hidden=at==="ready";$("prev").disabled=at==="over"?!R.ply:R.ply<=1;$("fwd").hidden=at!=="over";$("fwd").disabled=R.ply>=R.fens.length-1;$("alt").hidden=true;
  $("main").hidden=at==="ask";$("main").textContent=at==="over"?"Done":"Next";$("main").classList.add("primary");moves();guide()}
// The whole game plays through with the pieces.
function taught(){R.at="over";R.sel=null;R.ply=0;sound("done");ask("good","Correct!","Checkmate. Here is the game you pictured.","","");say("");draw();show();const tour=R.tour={},play=()=>{if(R&&R.tour===tour&&R.ply<R.fens.length-1){go(R.ply+1);setTimeout(play,750)}};setTimeout(play,900)}
const num=m=>m.n+(m.c==="w"?". ":"… ")+m.san,title=()=>`${R.g[0]} – ${R.g[1]}`;
// ready: who is playing. walk: one move at a time, nothing on the board. ask: find the move. over: the whole game with the pieces.
function show(){if(R.tut)return lesson();$("main").hidden=false;const m=R.mv[R.ply-1],first=!store.get("known",0),at=R.at;$("bar").hidden=at==="over";$("bar").firstElementChild.style.width=R.ply/R.q*100+"%";
  if(at==="ready")ask("",title(),R.g[2],"");
  else if(at==="walk")ask("move",num(m),"",m.c);
  else if(at==="ask")ask("",R.g[6]?`${COLOR[R.me]} to play and win`:`Find ${COLOR[R.me]}’s best move`,first?"Tap the square the piece is on, then where it goes":`After ${num(m)}`,R.me);
  if(at==="ready"&&first)say("The board stays empty. Picture every move.");
  $("prev").hidden=at==="ready"||at==="ask"&&R.seen;$("prev").disabled=at==="over"?!R.ply:R.ply<=1;$("fwd").hidden=at!=="over";$("fwd").disabled=R.ply>=R.fens.length-1;
  $("main").textContent=at==="ready"?"I’m ready":at==="walk"?"Next":at==="ask"?R.seen?"Show answer":"Show position":up()?`Level ${R.l+2}`:"Next game";$("main").classList.toggle("primary",at!=="ask");
  $("alt").hidden=!(at==="over"&&up());$("alt").textContent="Next game";moves()}
function ask(cls,b,small,dot,extra=R.at==="walk"||R.at==="ask"?time(ran()):""){$("ask").className="ask "+cls;$("ask").innerHTML=`${dot?`<span class="d ${dot}"></span>`:""}<span><b>${b}</b>${small?`<small>${small}</small>`:""}</span>${extra?`<span id="clock">${extra}</span>`:""}`}
function say(t,bad){$("msg").textContent=t;$("msg").className=bad?"bad":""}
// Four in a row solved first try without a look: time for longer games.
const up=()=>R.l<LAST&&store.get("streak",0)>=4;
function moves(){let h="";if(R.at==="over"){R.mv.forEach((m,i)=>{if(m.c==="w")h+=(i?"</span>":"")+`<span class="g"><u>${m.n}.</u>`;h+=`<button data-ply="${i+1}" class="${i===R.q?"tac":""}${i+1===R.ply?" cur":""}">${m.san}</button>`});h+="</span>"}
  $("moves").hidden=!h;$("moves").innerHTML=h;const c=$("moves").querySelector(".cur"),b=$("moves");if(c)b.scrollTop+=c.getBoundingClientRect().top-b.getBoundingClientRect().top-b.clientHeight/2+16}
// ---- the board
const el=sq=>$("board").querySelector(`[data-sq="${sq}"]`),flip=()=>R.me==="b";
function draw(slide){const see=R.at==="over"||R.seen,g=new Chess(R.fens[R.ply]),b=flip();let h="";for(let y=0;y<8;y++)for(let x=0;x<8;x++){const sq=b?F[7-x]+(y+1):F[x]+(8-y),p=see&&g.get(sq);h+=`<div class="sq" data-sq="${sq}">${p?`<i style="${img(p)}"></i>`:""}</div>`}
  $("board").innerHTML=h;$("ranks").innerHTML=[0,1,2,3,4,5,6,7].map(i=>`<span>${b?i+1:8-i}</span>`).join("");$("files").innerHTML=[0,1,2,3,4,5,6,7].map(i=>`<span>${F[b?7-i:i]}</span>`).join("");
  const m=see&&R.ply&&R.mv[R.ply-1];if(m){el(m.u.slice(0,2)).classList.add("last");el(m.u.slice(2,4)).classList.add(R.at==="over"&&R.ply===R.q+1?"ans":"last");
    const i=slide&&!calm.matches&&el(m.u.slice(2,4)).firstElementChild;if(i){const A=el(m.u.slice(0,2)).getBoundingClientRect(),B=el(m.u.slice(2,4)).getBoundingClientRect();i.style.zIndex=3;i.animate([{transform:`translate(${A.left-B.left}px,${A.top-B.top}px)`},{transform:"none"}],{duration:110,easing:"ease-out"})}}
  if(R.sel)el(R.sel).classList.add("sel")}
// ---- following the game
function next(){if(R.at==="ready"||R.at==="walk"){say("");if(R.at==="walk"&&R.ply===R.q){R.at="ask";R.since=performance.now();sound("done")}else{if(R.at==="ready")clock(true);R.at="walk";R.ply++;sound("move")}show()}}
function back(){if(R.at==="over")return go(R.ply-1,true);if(R.at==="ask"){if(R.seen)return;R.at="walk";R.sel=null;say("");draw()}else if(R.at==="walk"&&R.ply>1)R.ply--;else return;show()}
function go(n,own){if(R?.at!=="over")return;if(own)R.tour=null;n=Math.max(0,Math.min(R.fens.length-1,n));if(n===R.ply)return;const fwd=n===R.ply+1;R.ply=n;draw(fwd);show();if(fwd)sound("move")}
function attempt(from,to){if(R?.at!=="ask")return;const g=new Chess(R.fens[R.q]),x=R.mv[R.q],m=g.move({from,to,promotion:x.p||"q"});R.sel=null;
  if(R.tut){if(m&&m.from+m.to===x.u)return taught();sound("no");draw();return guide()}
  if(m&&(m.from+m.to===x.u||g.in_checkmate()))return over(true,m.from+m.to===x.u?"":m.san);
  sound("no");R.wrong++;draw();el(to).classList.add("no");say(m?`${m.san} isn’t it. Try again.`:`${from}–${to} isn’t a legal move here.`,true)}
function over(ok,other){const clean=ok&&!R.wrong&&!R.seen,r=clean?3:ok?2:1,D=done(),k=key(R.g);clock(false);const TT=total(),ms=Math.round(R.used),was=D[k],same=was?.[0]===r&&was[2];if(!was||r>was[0]||r===was[0]&&!(was[2]<=ms))store.set("done",{...D,[k]:[r,deep(R.g),ms]});count(TT,R.l,r,ms,deep(R.g));store.set("total",TT);store.set("log",[...store.get("log",[]),[Date.now(),R.l,k,r,ms]].slice(-500));store.set("known",1);store.set("streak",clean?store.get("streak",0)+1:0);told("puzzle",{level:R.l+1,puzzleId:k,result:ok?"solved":"skipped",ms,misses:R.wrong,peeks:R.seen?1:0,moves:deep(R.g)});
  R.at="over";R.sel=null;const san=R.mv[R.q].san;if(ok)sound("done");ask(ok?"good":"was",ok?"Correct!":`It was ${san}`,`${title()}, ${R.g[2]} · ${R.g[3]}`,"",ok?time(ms):"");say(ok&&same?ms<same?`New best time. It was ${time(same)}.`:`Your best is ${time(same)}.`:"");if(other)say(other?`${other} is mate too. The game went ${san}.`:"");draw();show();
  // The move and the next few play out by themselves. The rest of the game can be tapped through.
  const tour=R.tour={},end=Math.min(R.fens.length-1,R.q+5),play=()=>{if(R&&R.tour===tour&&R.ply<end){go(R.ply+1);setTimeout(play,R.ply===R.q+1?1000:750)}};setTimeout(play,500)}
function onward(l=R.l){R.tour=null;let i=nextIn(l,l===R.l?R.i:-1);if(i<0&&l<LAST&&nextIn(l+1)>=0)i=nextIn(++l);if(i<0)return view("home");begin(l,i)}
$("main").addEventListener("click",()=>{if(!R)return;if(R.tut&&R.at==="over")return view("home");if(R.at==="over"){if(up()){store.set("streak",0);return onward(R.l+1)}return onward()}if(R.at==="ask"){if(R.seen)return over(false);if(performance.now()-R.since<900)return;// a tap too many on Next is not a look
    R.seen=true;R.sel=null;say("");draw();return show()}next()});
$("alt").addEventListener("click",()=>{store.set("streak",0);onward()});$("prev").addEventListener("click",()=>R&&back());$("fwd").addEventListener("click",()=>R&&go(R.ply+1,true));
$("moves").addEventListener("click",e=>{const b=e.target.closest("[data-ply]");if(b)go(+b.dataset.ply,true)});
document.addEventListener("keydown",e=>{if(!R||e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key,btn=e.target.tagName==="BUTTON";
  if(R.at==="over"){const n={ArrowLeft:R.ply-1,ArrowRight:R.ply+1,ArrowUp:0,ArrowDown:R.fens.length-1}[k];if(n!==undefined){e.preventDefault();go(n,true)}else if(k==="Enter"&&!btn){e.preventDefault();$("main").click()}}
  else if(k==="ArrowLeft"){e.preventDefault();back()}else if(R.at!=="ask"&&!e.repeat&&(k==="ArrowRight"||(k===" "||k==="Enter")&&!btn)){e.preventDefault();next()}});
// ---- answering: tap the square the piece is on, then where it goes. Or drag from one to the other.
let D=null;const sqAt=e=>{const r=$("board").getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);return x<0||y<0||x>7||y>7?null:flip()?F[7-x]+(y+1):F[x]+(8-y)};
const paint=()=>{for(const s of $("board").querySelectorAll(".sel"))s.classList.remove("sel");if(R.sel)el(R.sel).classList.add("sel");if(R.tut)guide()};
$("board").addEventListener("pointerdown",e=>{if(R?.at!=="ask"||e.button>0||!e.isPrimary)return;e.preventDefault();const sq=sqAt(e);if(!sq)return;if(R.sel&&R.sel!==sq)return attempt(R.sel,sq);
  try{$("board").setPointerCapture(e.pointerId)}catch(_){}D={sq,was:R.sel===sq,x:e.clientX,y:e.clientY,ghost:null,r:$("board").getBoundingClientRect()};R.sel=sq;paint()});
$("board").addEventListener("pointermove",e=>{if(!D)return;if(!D.ghost){if(Math.hypot(e.clientX-D.x,e.clientY-D.y)<3)return;const i=el(D.sq).firstElementChild,g=D.ghost=document.createElement("div");g.id="ghost";if(i){g.style.backgroundImage=i.style.backgroundImage;i.style.opacity=.25}else g.className="dot";$("board").append(g)}
  const r=D.r,w=r.width/8;D.ghost.style.transform=`translate(${e.clientX-r.left-w/2}px,${e.clientY-r.top-w/2}px) scale(${D.ghost.className?.55:1.15})`});
$("board").addEventListener("pointerup",e=>{const d=D;D=null;if(!d||!R)return;if(!d.ghost){if(d.was){R.sel=null;paint()}return}d.ghost.remove();const to=sqAt(e),i=el(d.sq).firstElementChild;if(i)i.style.opacity="";R.sel=null;paint();if(to&&to!==d.sq)attempt(d.sq,to)});
$("board").addEventListener("pointercancel",()=>{if(D?.ghost)D.ghost.remove();D=null;if(R?.at==="ask"){R.sel=null;draw()}});
// ---- start page
function home(){const S=done(),A=GAMES[lv],nx=nextIn(lv);
  $("home").innerHTML=`<div class="start">${'<div class="sq"></div>'.repeat(64)}<button id="go" aria-label="Play"><svg viewBox="0 0 24 24"><path d="M6 3.600a1 1 0 0 1 1.500-.87l14 8.400a1 1 0 0 1 0 1.740l-14 8.400A1 1 0 0 1 6 20.400z"/></svg></button></div>
    <div><p class="lead">Level ${lv+1}<span>${RANGE[lv]} moves</span></p><div class="lvs" role="group" aria-label="Level">${GAMES.map((_,l)=>`<button data-l="${l}" aria-pressed="${l===lv}" aria-label="Level ${l+1}, ${RANGE[l]} moves">${l+1}</button>`).join("")}</div>
    <div class="gs">${A.map((g,i)=>{const r=S[key(g)]?.[0];return`<button data-g="${i}" class="${r?"s"+r:i===nx?"now":""}" aria-label="Game ${i+1}${r?", "+["","not solved","solved with help","solved first try"][r]:""}">${i+1}</button>`}).join("")}</div>
    ${Object.keys(S).length?`<button id="full" aria-label="Your stats, see all"><span class="head">Your stats<span>See all<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></span></span><span class="tiles">${tiles()}</span></button>`:""}</div>`;
  for(const b of $("home").querySelectorAll("[data-l]"))b.onclick=()=>{lv=+b.dataset.l;store.set("level",lv);home();$("home").querySelector(`[data-l="${lv}"]`).focus({preventScroll:true})};
  for(const b of $("home").querySelectorAll("[data-g]"))b.onclick=()=>begin(lv,+b.dataset.g);$("go").onclick=()=>begin(lv,Math.max(0,nx));if($("full"))$("full").onclick=()=>{all=false;view("stats")}}
// ---- stats. Accuracy: solved first try without seeing the board.
let all=false;const pct=b=>b[0]?Math.round(b[1]/b[0]*100)+"%":"–",spent=ms=>ms<6e4?Math.round(ms/1000)+"s":ms<36e5?Math.round(ms/6e4)+" min":(ms/36e5).toFixed(1)+" h",sum=T=>Object.values(T.by).reduce((a,b)=>a.map((x,i)=>x+b[i]),[0,0,0]);
function tiles(){const T=total();return`<div><b>${Object.keys(done()).length}</b><small>Finished</small></div><div><b>${pct(sum(T))}</b><small>Accuracy</small></div><div><b>${spent(T.ms)}</b><small>Time spent</small></div>`}
function stats(){const T=total(),D=done(),ok=Object.values(D).filter(x=>x[0]>1),long=Math.max(0,...Object.values(D).filter(x=>x[0]===3).map(x=>x[1])),pace=T.pace[1]?T.pace[0]/T.pace[1]/1000:0,L=[...store.get("log",[])].reverse().filter(x=>LEVEL[x[2]]),day=t=>new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"});
  $("stats").innerHTML=`<div><h2>Overall</h2><div class="tiles">${tiles()}<div><b>${ok.length}</b><small>Solved</small></div><div><b>${pace?(pace<9.95?pace.toFixed(1):Math.round(pace))+"s":"–"}</b><small>Per move</small></div><div><b>${long||"–"}</b><small>Most moves</small></div></div>
    <h2>Accuracy</h2><div class="rows">${GAMES.map((A,l)=>`<div class="row lv"><span>Level ${l+1}</span><span class="muted">${A.filter(g=>D[key(g)]).length} of ${A.length}</span><b class="ch">${pct(T.by[l]||[0])}</b></div>`).join("")}</div></div>
    <div>${L.length?`<h2>Recent games</h2><div class="rows">${L.slice(0,all?L.length:8).map(x=>{const g=LEVEL[x[2]][1];return`<div class="row ses"><span>${g[0]} – ${g[1]}<small>${day(x[0])} · Level ${x[1]+1}</small></span><b class="r${x[3]}">${["","Missed","With help","First try"][x[3]]}</b><span class="ch">${time(x[4])}</span></div>`}).join("")}</div>${L.length>8&&!all?'<button class="btn" id="more">Show all</button>':""}`:""}</div>`;
  if($("more"))$("more").onclick=()=>{all=true;stats()}}
function view(v){clock(false);for(const k of ["home","play","stats"])$(k).hidden=k!==v;document.querySelector("header b").textContent=v==="stats"?"Your stats":"Deep Visualization";$("how").hidden=v==="play"||v==="stats";if(v==="stats")stats();if(v!=="play"){if(R?.tut)store.set("tut",1);R=null}say("");if(v==="home")home();scrollTo(0,0)}
$("how").addEventListener("click",teach);
$("back").addEventListener("click",()=>{if(!$("home").hidden)tell({home:true,level:LADDER.games(GAMES,done())});else view("home")});
// Inside another page: ready, home and sound go through messages.
const tell=m=>{if(parent!==window)parent.postMessage({games:m},"*")};
// What was played, for the Dojo site. The coordinates are always beside the board here.
function told(type,o){tell({did:{type,coords:true,...o}})}
addEventListener("message",e=>{if(e.source!==parent||!e.data)return;if(typeof e.data.muted==="boolean"&&e.data.muted!==muted){muted=e.data.muted;store.set("muted",muted);showMute()}});
showMute();if(typeof Chess==="undefined")$("home").innerHTML='<p class="lead">The chess rules didn’t load. Reload the page to try again.</p>';else{view("home");
  // The tutorial opens by itself the first time, for anyone who has not played yet. Leaving it is skipping it; "?" plays it again.
  if(!store.get("tut",store.get("known",0)||Object.keys(done()).length?1:0))teach()}
tell({ready:true});
