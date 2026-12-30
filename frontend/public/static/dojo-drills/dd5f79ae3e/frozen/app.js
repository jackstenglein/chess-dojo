// Stepping Stone: the pieces stay where they were N moves ago (each side). Picture the moves in the list, then find the tactic for the side to move.
const $=id=>document.getElementById(id),F="abcdefgh",SET=5,COLOR={w:"White",b:"Black"};
const kept={},store={get(k,d){if(k in kept)return kept[k];try{const v=localStorage.getItem("frozen-board:"+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){kept[k]=v;try{localStorage.setItem("frozen-board:"+k,JSON.stringify(v))}catch(e){}}};
const img=p=>`background-image:url(${PIECE_IMG[p.color+p.type.toUpperCase()]})`,avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0,calm=matchMedia("(prefers-reduced-motion:reduce)");
const secs=ms=>{const s=ms/1000;return s<59.95?s.toFixed(s<10?1:0)+"s":Math.floor(Math.round(s)/60)+"m "+String(Math.round(s)%60).padStart(2,"0")+"s"},spent=ms=>ms<6e4?Math.round(ms/1000)+"s":ms<36e5?Math.round(ms/6e4)+" min":(ms/36e5).toFixed(1)+" h";
const U=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||"q"}),each=n=>n===1?"1 move":n+" moves";
// ---- sound
let muted=store.get("muted",false),AC;
function tone(f,at,len,v,type="sine"){const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+at;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+len)}
// Starting sound can hold up the page for a moment. With a mouse that would be felt on the first press, so it is done ahead, soon after the page opens.
if(!muted&&matchMedia("(hover:hover)").matches)setTimeout(()=>{try{AC=AC||new (window.AudioContext||window.webkitAudioContext)()}catch(e){}},400);
function sound(k){if(muted)return;try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume();if(k==="move")tone(260,0,.06,.16,"triangle");else if(k==="no")tone(170,0,.16,.14,"triangle");else{tone(784,0,.28,.1);tone(1175,.08,.36,.09)}}catch(e){}}
function showMute(){$("mute").setAttribute("aria-pressed",muted);$("mute").innerHTML=`<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>${muted?'<path d="m16 9.500 5 5M21 9.500l-5 5"/>':'<path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`}
$("mute").addEventListener("click",()=>{muted=!muted;store.set("muted",muted);showMute();tell({muted})});
// ---- what is saved. Sessions: {at, ms, n, k: level and set (before 30 December 2026 d: moves before the tactic, 0 = mixed), r: [[id, puzzle rating, ms, wrong tries, 1 if shown, moves before], …]}
const sessions=()=>store.get("sessions",[]),okay=x=>!x[3]&&!x[4],far=(s,x)=>x[5]||s.d||1;
// 4 levels (1 to 4 moves before the tactic) of 6 stages, easy to hard, of 5 sets: the first 5 of the 9 in sets.js, the other 4 are kept to add later. A set is k = 1 to 30 in its level n. sets: {"n-k": {c: most right on the first try, ms}}. 3 of 5 clear it, for one star, 4 are two and 5 three.
for(const l of STEPS)for(const s of l)s.splice(5);
const PER=STEPS[0][0].length,ALL=PER*STEPS[0].length,LAST=STEPS.length,idOf=m=>m.n+"-"+m.k,stage=k=>Math.floor((k-1)/PER),recs=()=>store.get("sets",{}),stars=o=>o?Math.max(0,o.c-2):0,level=()=>LADDER.frozen(recs());
const puzzles=m=>STEPS[m.n-1][stage(m.k)][(m.k-1)%PER].split(" ").map(id=>({...FROZEN[m.n-1].find(p=>p.id===id),d:m.n}));
const clearedIn=(n,R=recs())=>{let c=0;for(let k=1;k<=ALL;k++)if(stars(R[n+"-"+k]))c++;return c},after=m=>m.k<ALL?{n:m.n,k:m.k+1}:m.n<LAST?{n:m.n+1,k:1}:null;
// Every set left halfway is kept, after each puzzle and each wrong try. left: the one left last. next: the set after the one just played.
const opened=()=>store.get("halfway",{});
function keep(){if(!R.tut&&(R.log.length||R.wrong)){store.set("halfway",{...opened(),[idOf(R)]:{at:R.at,used:R.used,log:R.log,wrong:R.done?0:R.wrong}});store.set("next",{n:R.n,k:R.k})}}
// The set to go on with in a level: the one left or up next, else the first that is not cleared.
function upIn(n){const x=store.get("next",null),R=recs();if(x?.n===n&&(opened()[idOf(x)]||!stars(R[idOf(x)])))return x.k;for(let k=1;k<=ALL;k++)if(!stars(R[n+"-"+k]))return k;return 1}
function upLevel(){const x=store.get("next",null);if(x&&(opened()[idOf(x)]||clearedIn(x.n)<ALL))return x.n;for(let n=1;n<=LAST;n++)if(clearedIn(n)<ALL)return n;return 1}
let lv=0,sel=0,R=null;
// The guided first puzzle: 1.Ne5 Qb5, and the knight that is on e5 by then mates on f7. Not counted anywhere.
const FIRST={id:"yqurd",r:887,theme:"Smothered mate",fen:"6rk/pp4pp/8/8/2NQ4/1q1P3P/1P1K4/8 w - - 0 1",lead:["c4e5","b3b5"],sol:["e5f7"],d:1};
function begin(){play({n:lv,k:sel})}
function play(m){const o=opened()[idOf(m)];lv=m.n;sel=m.k;R={...m,set:puzzles(m),i:0,log:[],at:Date.now(),used:0};if(o){Object.assign(R,{i:o.log.length,log:o.log,at:o.at,used:o.used});if(R.i>=SET)return finish()}else told("setStart",{level:m.n,set:m.k});view("play");round(o?.wrong)}
function teach(){R={tut:1,i:0,log:[],at:0,used:0};view("play");round()}
function round(wrong=0){const p=R.tut?FIRST:R.set[R.i];
  const g=new Chess(p.fen),fens=[p.fen],mv=[];let n=1;for(const u of p.lead){const c=g.turn(),m=g.move(U(u));mv.push({san:m.san,c,n,u});if(c==="b")n++;fens.push(g.fen())}
  Object.assign(R,{p,g,me:g.turn(),mv,fens,num:n,lead:mv.length,ply:0,done:false,sel:null,wrong,t0:performance.now(),tour:null});
  draw();ask("","Play the winning move on the board",`${COLOR[R.me]} to move after ${R.mv.at(-1).san}`);say("");foot();pips();keep();if(R.tut)lesson()}
function arrow(u,color){const at=q=>{const x=F.indexOf(q[0])+.5,y=8.5-+q[1];return flip()?[8-x,8-y]:[x,y]},[x,y]=at(u.slice(0,2)),[X,Y]=at(u.slice(2,4)),l=Math.hypot(X-x,Y-y),a=(X-x)/l,b=(Y-y)/l,p=(t,n)=>`${(X-a*t-b*n).toFixed(2)} ${(Y-b*t+a*n).toFixed(2)}`;
  $("board").insertAdjacentHTML("beforeend",`<svg id="arrow" viewBox="0 0 8 8" aria-hidden="true"><g fill="${color}" stroke="${color}" opacity=".92"><path d="M${x+a*.3} ${y+b*.3}L${X-a*.4} ${Y-b*.4}" stroke-width=".17" stroke-linecap="round"/><path d="M${p(.05,0)}L${p(.48,.25)}L${p(.48,-.25)}z" stroke="none"/></g></svg>`)}
// Three short steps: an arrow for each move to picture, then the two squares to tap. The pieces never move.
function lesson(){const k=R.tut,m=R.mv[k-1];$("arrow")?.remove();for(const e of $("board").querySelectorAll(".guide"))e.classList.remove("guide");
  if(k<3){arrow(m.u,"#ffce40");
    ask("",k===1?"The pieces never move":"Then Black’s move",`Picture ${m.san} in your head`)}
  else{ask("","Play the winning move on the board","The knight is on e5 now. Tap e5, then f7.");guide()}
  foot()}
function guide(){for(const e of $("board").querySelectorAll(".guide"))e.classList.remove("guide");if(R?.tut===3&&!R.done)el(R.sel==="e5"?"f7":"e5").classList.add("guide")}

function ask(cls,b,small){$("ask").className="ask "+cls;$("ask").innerHTML=`${cls==="good"||cls==="was"?"":`<span class="d ${R.me}"></span>`}<span><b>${b}</b><small>${small}</small></span>`}
function say(t,bad){$("msg").textContent=t;$("msg").className=bad?"bad":""}
function pips(){$("pips").hidden=!!R.tut;$("pips").innerHTML=Array.from({length:SET},(_,i)=>{const x=R.log[i];return`<i class="${x?okay(x)?"ok":"bad":i===R.i?"cur":""}"></i>`}).join("")}
function foot(){$("play").classList.toggle("ice",!R.done);for(const b of document.querySelectorAll("[data-go]")){b.hidden=!R.done;b.disabled=b.dataset.go==="prev"?!R.ply:R.ply>=R.fens.length-1}
  $("show").hidden=R.tut===3&&!R.done;$("show").textContent=R.tut?R.done?"Done":"Next":!R.done?R.sel?"Cancel":"Show me":R.i+1<SET?"Next puzzle":"See results";$("show").classList.toggle("primary",R.done||!!R.tut);moves()}
// Until the puzzle is over the list only shows the moves to picture. Then every move can be tapped.
function moves(){let h="",open=false;R.mv.forEach((m,i)=>{if(m.c==="w"||!i){h+=(open?"</span>":"")+`<span class="g"><u>${m.n}${m.c==="b"?"…":"."}</u>`;open=true}h+=`<button data-ply="${i+1}" class="${i===R.lead?"tac":""}${R.done?i+1===R.ply?" cur":"":R.tut===i+1?" cur":""}"${R.done?"":" disabled"}>${m.san}</button>`});$("moves").innerHTML=h+(open?"</span>":"")}
// ---- board
const el=sq=>$("board").querySelector(`[data-sq="${sq}"]`),flip=()=>R.me==="b";
function draw(slide){const g=new Chess(R.fens[R.ply]),b=flip();let h="";for(let y=0;y<8;y++)for(let x=0;x<8;x++){const sq=b?F[7-x]+(y+1):F[x]+(8-y),p=g.get(sq);h+=`<div class="sq" data-sq="${sq}">${p?`<i style="${img(p)}"></i>`:""}</div>`}
  $("board").innerHTML=h;$("ranks").innerHTML=[0,1,2,3,4,5,6,7].map(i=>`<span>${b?i+1:8-i}</span>`).join("");$("files").innerHTML=[0,1,2,3,4,5,6,7].map(i=>`<span>${F[b?7-i:i]}</span>`).join("");
  const m=R.done&&R.ply&&R.mv[R.ply-1];if(m){el(m.u.slice(0,2)).classList.add("last");el(m.u.slice(2,4)).classList.add(R.ply===R.lead+1?"ans":"last");
    const i=slide&&!calm.matches&&el(m.u.slice(2,4)).firstElementChild;if(i){const A=el(m.u.slice(0,2)).getBoundingClientRect(),B=el(m.u.slice(2,4)).getBoundingClientRect();i.style.zIndex=3;i.animate([{transform:`translate(${A.left-B.left}px,${A.top-B.top}px)`},{transform:"none"}],{duration:180,easing:"ease-out"})}}
  if(R.sel)el(R.sel).classList.add("sel")}
function go(n,own){if(!R||!R.done)return;if(own)R.tour=null;n=Math.max(0,Math.min(R.fens.length-1,n));if(n===R.ply)return;const fwd=n===R.ply+1;R.ply=n;draw(fwd);foot();if(fwd)sound("move")}
// ---- answering on the board: the piece may not be on its square yet
function attempt(from,to,promo){if(!R||R.done)return;const x=R.p.sol[0],m=R.g.move({from,to,promotion:promo||"q"});R.sel=null;
  const right=m&&(m.from+m.to===x.slice(0,4)||R.g.in_checkmate());if(m)R.g.undo();
  if(right)return over(m,false);
  sound("no");draw();if(R.tut)return guide();R.wrong++;keep();el(to).classList.add("no");say(m?`${m.san} isn’t it. Try again.`:`${from}–${to} can’t be played after those moves.`,true)}
function over(m,shown){const ms=performance.now()-R.t0,p=R.p,g=new Chess(R.fens.at(-1)),line=m?m.from+m.to===p.sol[0].slice(0,4)?p.sol:[m.from+m.to]:p.sol;let n=R.num;
  for(const u of line){const c=g.turn(),x=g.move(U(u));R.mv.push({san:x.san,c,n,u});if(c==="b")n++;R.fens.push(g.fen())}
  R.done=true;R.used+=ms;const row=[p.id,p.r,Math.round(ms),R.wrong,shown?1:0,p.d];if(!R.tut){R.log.push(row);save();keep();told("puzzle",{level:R.n,set:R.k,puzzleId:p.id,rating:Math.round(p.r),result:shown?"skipped":"solved",ms:row[2],misses:R.wrong,moves:p.d})}
  if(!shown)sound("done");const san=R.mv[R.lead].san;ask(shown?"was":"good",shown?`It was ${san}`:"Correct!",R.tut?p.theme:`${p.theme}${shown?"":" · "+secs(ms)}`);say("");R.sel=null;draw();foot();pips();
  // A right move: a green arrow at once, before anything moves.
  if(m)arrow(m.from+m.to,"#30d158");
  // Everything plays out from the frozen position, up to the tactic and what follows.
  const tour=R.tour={},play=()=>{if(R&&R.tour===tour&&R.ply<R.fens.length-1){go(R.ply+1);setTimeout(play,R.ply===R.lead?900:560)}};setTimeout(play,m?1000:650)}
function onward(){R.tour=null;if(R.tut)return view("home");if(R.i+1<SET){R.i++;round()}else finish()}
function save(){const a=sessions().filter(s=>s.at!==R.at);a.push({at:R.at,ms:Math.round(R.used),n:R.n,k:R.k,r:R.log});store.set("sessions",a.slice(-1000))}
// Board input: tap the square the piece is on by then, tap where it goes. Or drag, from that square, with or without a piece there.
let D=null;const sqAt=e=>{const r=$("board").getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);return x<0||y<0||x>7||y>7?null:flip()?F[7-x]+(y+1):F[x]+(8-y)};
const paint=()=>{for(const s of $("board").querySelectorAll(".sel"))s.classList.remove("sel");if(R.sel)el(R.sel).classList.add("sel");if(R.tut)guide()};
// The wrong piece in hand: Cancel (the button under the board while a piece is picked), the same square again, a tap beside the board, Esc or the right mouse button puts it back. None of it counts as a try.
const cancel=()=>{if(!R||R.done||!R.sel)return;R.sel=null;paint();if(!R.tut)foot()};
// Another piece of yours, there now or in the picture, that this one cannot move to: you want that piece instead.
const other=(from,to)=>{const own=g=>g.get(to)?.color===R.me;return(own(R.g)||own(new Chess(R.p.fen)))&&!R.g.moves({verbose:true}).some(m=>m.from===from&&m.to===to)};
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#board,button"))cancel()});$("board").addEventListener("contextmenu",e=>{if(R?.sel)e.preventDefault();cancel()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!D)cancel()});
$("board").addEventListener("pointerdown",e=>{if(!R||R.done||e.button>0||!e.isPrimary)return;e.preventDefault();if(R.tut&&R.tut<3)return;const sq=sqAt(e);if(!sq)return;if(R.sel&&R.sel!==sq&&!other(R.sel,sq)){attempt(R.sel,sq);if(!R.done&&!R.tut)foot();return}
  try{$("board").setPointerCapture(e.pointerId)}catch(_){}D={sq,was:R.sel===sq,x:e.clientX,y:e.clientY,ghost:null};R.sel=sq;paint()});
$("board").addEventListener("pointermove",e=>{if(!D)return;if(!D.ghost){if(Math.hypot(e.clientX-D.x,e.clientY-D.y)<5)return;const i=el(D.sq).firstElementChild,g=D.ghost=document.createElement("div");g.id="ghost";if(i){g.style.backgroundImage=i.style.backgroundImage;i.style.opacity=.25}else g.className="dot";$("board").append(g)}
  const r=$("board").getBoundingClientRect(),w=r.width/8;D.ghost.style.transform=`translate(${e.clientX-r.left-w/2}px,${e.clientY-r.top-w/2}px) scale(${D.ghost.className?.55:1.15})`});
$("board").addEventListener("pointerup",e=>{const d=D;D=null;if(!d||!R)return;if(!d.ghost){if(d.was){R.sel=null;paint()}if(!R.tut)foot();return}d.ghost.remove();const to=sqAt(e),i=el(d.sq).firstElementChild;if(i)i.style.opacity="";R.sel=null;paint();if(to&&to!==d.sq&&!other(d.sq,to))attempt(d.sq,to);if(!R.done&&!R.tut)foot()});
$("board").addEventListener("pointercancel",()=>{if(D?.ghost)D.ghost.remove();D=null;if(R&&!R.done){R.sel=null;draw();if(!R.tut)foot()}});
$("show").addEventListener("click",()=>{if(!R)return;if(R.done)onward();else if(R.tut){R.tut++;lesson()}else if(R.sel)cancel();else over(null,true)});
$("moves").addEventListener("click",e=>{const b=e.target.closest("[data-ply]");if(b)go(+b.dataset.ply,true)});
for(const b of document.querySelectorAll("[data-go]"))b.addEventListener("click",()=>go(R.ply+(b.dataset.go==="next"?1:-1),true));
document.addEventListener("keydown",e=>{if(!R||e.metaKey||e.ctrlKey||e.altKey)return;const k={ArrowLeft:R.ply-1,ArrowRight:R.ply+1,ArrowUp:0,ArrowDown:R.fens.length-1}[e.key];
  if(R.done&&k!==undefined){e.preventDefault();go(k,true)}else if(R.done&&e.key==="Enter"&&e.target.tagName!=="BUTTON"){e.preventDefault();onward()}});
// ---- results, start page, stats
const NAME=s=>s.n?`Level ${s.n}${s.k?" · Set "+s.k:""}`:s.d?each(s.d)+" before":"Mixed",pct=v=>Math.round(v.filter(okay).length/v.length*100)+"%";
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.500 2.900 6.200 6.800.8-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.8z"/></svg>';
function bar(n){const c=clearedIn(n);return`<div class="prog"><span class="bar"><i style="width:${c/ALL*100}%"></i></span><span>${c}/${ALL}</span></div>`}
function finish(){const m={n:R.n,k:R.k},s=sessions().find(s=>s.at===R.at),n=s.r.filter(okay).length,A=recs(),id=idOf(m),old=A[id],was=clearedIn(m.n),st=Math.max(0,n-2),nx=after(m),{[id]:_,...rest}=opened();R.tour=null;
  store.set("sets",{...A,[id]:!old||n>old.c||n===old.c&&s.ms<old.ms?{c:n,ms:s.ms}:old});store.set("halfway",rest);store.set("next",nx);told("setEnd",{level:m.n,set:m.k,solved:n,cleared:st>0,ms:s.ms});
  const up=was<ALL&&clearedIn(m.n)===ALL;
  $("end").innerHTML=`<h1>${n===SET?"Perfect!":st?"Set complete":"Not cleared"}</h1><div class="stars" role="img" aria-label="${st} of 3 stars">${[1,2,3].map(i=>`<i class="${i<=st?"on":""}">${STAR}</i>`).join("")}</div><div class="big">${n}/${SET}</div><div class="vs${st?"":" slow"}">${up?`Level ${m.n} complete!`:st?"":"3 right clears the set"}</div><p class="lead">Level ${m.n} · Set ${m.k}</p>${bar(m.n)}
    <div class="tiles"><div><b>${secs(avg(s.r.map(x=>x[2])))}</b><small>Average</small></div><div><b>${m.n}</b><small>${m.n>1?"Moves":"Move"} ahead</small></div><div><b>${secs(s.ms)}</b><small>Total time</small></div></div>
    ${nx?'<button class="btn primary" id="nextset">Next Set</button>':""}${st&&nx?"":`<button class="btn${nx?"":" primary"}" id="again">Try Again</button>`}`;
  view("end");lv=nx?nx.n:m.n;sel=nx?nx.k:m.k;if($("again"))$("again").onclick=()=>play(m);if(nx)$("nextset").onclick=()=>play(nx)}
function trend(v){if(v.length<6)return"";const k=Math.min(24,v.length),g=Array.from({length:k},(_,i)=>v[Math.round(i*(v.length-1)/(k-1))]),lo=Math.min(...g),hi=Math.max(...g),y=x=>(70-(x-lo)/(hi-lo||1)*62).toFixed(1);
  return`<div class="trend"><svg viewBox="0 0 300 76" preserveAspectRatio="none" role="img" aria-label="Solve rate from ${Math.round(g[0])}% to ${Math.round(g[k-1])}%"><path d="M0 75H300" stroke="#ffffff24" vector-effect="non-scaling-stroke"/><path d="M${g.map((x,i)=>(i/(k-1)*300).toFixed(1)+" "+y(x)).join("L")}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><div><span>${Math.round(g[0])}%</span><span>${Math.round(g[k-1])}%</span></div></div>`}
// Solve rate over the last 20 puzzles, from the 20th on.
const rates=A=>{const v=A.flatMap(s=>s.r).map(x=>okay(x)?100:0);return v.slice(19).map((_,i)=>avg(v.slice(i,i+20)))};
let all=false;
const tiles=A=>`<div><b>${A.flatMap(s=>s.r).filter(x=>!x[4]).length}</b><small>Solved</small></div><div><b>${pct(A.flatMap(s=>s.r))}</b><small>Solve rate</small></div><div><b>${spent(A.reduce((a,s)=>a+s.ms,0))}</b><small>Time spent</small></div>`,played=()=>sessions().filter(s=>s.r.length);
function stats(){const A=played(),L=[...A].reverse(),day=t=>new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"})+", "+new Date(t).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
  // Solve rate and time at each distance: the last 20, and how the solve rate compares with the ones before.
  const rows=[1,2,3,4].map(d=>{const v=A.flatMap(s=>s.r.filter(x=>far(s,x)===d));if(!v.length)return"";const now=v.slice(-20),was=v.slice(0,-20),c=was.length>=5?parseInt(pct(now))-parseInt(pct(was)):0,ok=now.filter(x=>!x[4]);
    return`<div class="row lv"><span>${each(d)} before</span><b>${pct(now)}${c?` <span class="ch${c>0?" up":""}">${c>0?"+":"−"}${Math.abs(c)}</span>`:""}</b><span class="ch">${ok.length?secs(avg(ok.map(x=>x[2]))):"–"}</span></div>`}).join("");
  $("stats").innerHTML=`<div><h2>Overall</h2><div class="tiles">${tiles(A)}</div>${trend(rates(A))}<h2>Solve rate</h2><div class="rows">${rows}</div></div>
    <div><h2>Sessions</h2><div class="rows">${L.slice(0,all?L.length:8).map(s=>`<div class="row ses"><span>${NAME(s)}<small>${day(s.at)} · ${spent(s.ms)}</small></span><b>${s.r.filter(okay).length}/${s.r.length}</b><span class="ch">${secs(avg(s.r.map(x=>x[2])))}</span></div>`).join("")}</div>${!all&&L.length>8?`<button class="btn" id="more" style="margin-top:8px">All ${L.length} sessions</button>`:""}</div>`;
  if($("more"))$("more").onclick=()=>{all=true;stats()}}
const ARROW=d=>`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const ICE=`<svg aria-hidden="true" viewBox="4 4 192 192"><defs><filter id="chalk" x="0" y="0" width="200" height="200" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".22" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4.5"/></filter></defs><rect x="6" y="6" width="188" height="188" rx="12" fill="#d79a4a"/><path d="M6 182 18 170H182L194 182A12 12 0 0 1 182 194H18A12 12 0 0 1 6 182z" fill="#a8692a"/><rect x="18" y="18" width="164" height="164" rx="4" fill="#1d3a34"/><path d="M18 22a4 4 0 0 1 4-4h100L18 122z" fill="#fff" opacity=".05"/><g fill="none" stroke-linecap="round" filter="url(#chalk)"><path d="M76 29Q73 100 75 171M125 28Q127 100 124 172M29 75Q100 73 171 76M28 125Q100 127 172 124" stroke="#f4f6f1" stroke-width="5"/><g stroke="#9fe0fb" stroke-width="7"><path d="M36 35Q51 48 65 64M64 36Q48 51 35 65"/><path d="M136 35Q151 48 165 64M164 36Q148 51 135 65"/><path d="M86 85Q101 98 115 114M114 86Q98 101 85 115"/></g><g stroke="#ffd45a" stroke-width="7"><path d="M104 34C88 31 82 46 85 56C89 68 109 69 115 56C120 44 112 33 97 35"/><path d="M54 134C38 131 32 146 35 156C39 168 59 169 65 156C70 144 62 133 47 135"/><path d="M154 84C138 81 132 96 135 106C139 118 159 119 165 106C170 94 162 83 147 85"/></g><g stroke="#ff9d6b" stroke-width="6" stroke-linejoin="round"><path d="M154 122C148 160 112 176 78 160M92 153 77 160 88 173"/><path d="M42 125C40 92 52 62 78 49M62 47 79 48 73 64"/></g></g></svg>`,CHECK=`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ffd23f"/><path d="m7 12.500 3.500 3.500L17 9" fill="none" stroke="#5a3200" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function home(from){const A=played(),R=recs(),H=opened();
  $("home").innerHTML=`<div class="lvtop${clearedIn(lv)===ALL?" full":""}"><div class="pick"><button class="arrow" data-step="-1" aria-label="Previous level"${lv<2?" disabled":""}>${ARROW("m15 5-7 7 7 7")}</button><div class="lvwho"><i class="pic">${ICE}</i><h1 class="name" aria-live="polite">Level ${lv}<small>${each(lv)} ahead</small></h1></div><button class="arrow" data-step="1" aria-label="Next level"${lv===LAST?" disabled":""}>${ARROW("m9 5 7 7-7 7")}</button></div><div class="prog"><span class="bar">${RANGE[lv-1].map((_,g)=>{const d=Array.from({length:PER},(_,i)=>g*PER+i+1).filter(k=>stars(R[lv+"-"+k])).length;return`<i${d===PER?' class="on"':""}><b style="width:${d/PER*100}%"></b></i>`}).join("")}</span><span>${clearedIn(lv)}/${ALL}</span></div></div>
    <div class="lvl${from?" from-"+from:""}"><div class="rung">${RANGE[lv-1].map((r,g)=>{const ks=Array.from({length:PER},(_,i)=>g*PER+i+1);const c=ks.filter(k=>stars(R[lv+"-"+k])).length;return`<section class="stage" role="group" aria-label="Stage ${g+1}"><h2${c===PER?' class="full"':""}>Stage ${g+1}<em>${r.join("–")}</em><span>${c}/${PER}</span>${c===PER?CHECK:""}</h2>${ks.map(k=>{const st=stars(R[lv+"-"+k]),on=H[lv+"-"+k]?.log.length;return`<button class="node${st?" done":""}" data-k="${k}" aria-label="Set ${k}${st?`, cleared, ${st} of 3 stars`:on?", started":""}">${k}${st?`<small>${"★".repeat(st)}</small>`:on?`<i class="part"><b style="width:${on/SET*100}%"></b></i>`:""}</button>`}).join("")}</section>`}).join("")}</div></div>
    <button class="btn primary" id="go"></button>
    ${A.length?`<button id="full" aria-label="Your stats, see all"><span class="head">Your stats<span>See all${ARROW("m9 5 7 7-7 7")}</span></span><span class="tiles">${tiles(A)}</span></button>`:""}`;
  const choose=k=>{sel=k;for(const e of $("home").querySelectorAll(".node")){const on=+e.dataset.k===k;e.classList.toggle("sel",on);e.setAttribute("aria-pressed",on)}$("go").innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg>${H[lv+"-"+k]?"Continue":"Start"} Set ${k}`};
  for(const b of $("home").querySelectorAll(".node"))b.onclick=()=>choose(+b.dataset.k);
  for(const b of $("home").querySelectorAll("[data-step]"))b.onclick=()=>step(+b.dataset.step);
  choose(sel);$("go").onclick=begin;if($("full"))$("full").onclick=()=>{all=false;view("stats")};
  // The list shows about two rows and a half, and opens on the set that is up.
  const g=$("home").querySelector(".rung"),e=g.querySelector(".sel");const top=e.parentNode.offsetTop-g.querySelector(".stage").offsetTop;g.scrollTop=e.offsetTop+e.offsetHeight-top>g.clientHeight?e.offsetTop-g.querySelector(".node").offsetTop:top}
function step(d){const n=lv+d;if(n<1||n>LAST)return;lv=n;sel=upIn(n);home(d>0?"r":"l")}
document.addEventListener("keydown",e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d&&!$("home").hidden&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();step(d)}});
function view(v){for(const k of ["home","play","end","stats"])$(k).hidden=k!==v;$("how").hidden=v==="play"||v==="stats";document.querySelector("header b").textContent=v==="stats"?"Your stats":v==="play"&&!R.tut?`Level ${R.n} · Set ${R.k}`:"Stepping Stone";if(v==="stats")stats();if(v!=="play"){if(R?.tut)store.set("tut",1);R=null}if(v==="home"){lv=upLevel();sel=upIn(lv);home()}scrollTo(0,0)}
$("how").addEventListener("click",teach);
$("back").addEventListener("click",()=>{if(!$("home").hidden)tell({home:true,level:level()});else view("home")});
let hid=0;document.addEventListener("visibilitychange",()=>{if(document.hidden)hid=performance.now();else if(hid){if(R&&!R.done)R.t0+=performance.now()-hid;hid=0}});
// Inside another page: ready, home and sound go through messages.
const tell=m=>{if(parent!==window)parent.postMessage({frozen:m},"*")};
// What was played, for the Dojo site. The coordinates are always beside the board here.
function told(type,o){tell({did:{type,coords:true,...o}})}
addEventListener("message",e=>{if(e.source!==parent||!e.data)return;if(typeof e.data.muted==="boolean"&&e.data.muted!==muted){muted=e.data.muted;store.set("muted",muted);showMute()}});
showMute();if(typeof Chess==="undefined")$("home").innerHTML='<p class="lead">The chess rules didn’t load. Reload the page to try again.</p>';else{view("home");
  // The tutorial opens by itself the first time. Leaving it is skipping it; "?" plays it again.
  if(!store.get("tut",0))teach()}
tell({ready:true});
