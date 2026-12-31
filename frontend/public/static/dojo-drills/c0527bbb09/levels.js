// The level of each drill in the Vision Trainer, shown on its boxes: {lv: 1 to 6 (Stepping Stone has 4), p: how far to the next level, 0 to 1, max: true when there is nothing left}.
// Each one is worked out only from what that drill saves itself, so no drill can move another.
const LADDER=(()=>{
  const read=(drill,k,d)=>{try{const v=localStorage.getItem(drill+":"+k);return v==null?d:JSON.parse(v)??d}catch(e){return d}},is=(lv,p)=>({lv,p:Math.max(0,Math.min(1,p)),max:lv===6&&p>=1});
  // Piece Vision: how many right in 1 minute, three times, to leave levels 1 to 5. The aim is the average of the next cohort group (800–1200, 1200–1600, 1600–2000, 2000–2400, 2400+).
  // These are guesses, to be replaced by real averages once the drill is on the Dojo site.
  const NEED=[3,5,7,8,10],TIMES=3;
  // What is saved: {lv, n: times the number was reached at this level}. A finished minute goes in, the new state comes out.
  const visionAdd=(o,score)=>{if(o.lv>5||score<NEED[o.lv-1])return o;return o.n+1<TIMES?{lv:o.lv,n:o.n+1}:{lv:o.lv+1,n:0}};
  const vision=o=>o.lv>5?is(6,1):is(o.lv,o.n/TIMES);
  // Square Color and Mate in One: one good run is a level, 1 minute in Square Color and 3 minutes in Mate in One (TIME). In Square Color a wrong answer takes one off. The Square Color numbers are the averages of the next cohort group on the Dojo site (12, 14.4, 19.8, 31.2 on 2026-12-28, worked out from its untimed drill: 204 members, 641 sessions, only 11 members at 2000–2400), rounded; 40 for 2400+ is a guess. Mate in One: all guesses.
  // Mate in One has 3 pieces on levels 1 and 2 and 4 pieces after that. What is saved: {lv, b: the best run at this level}, and for Mate in One t: 180.
  const GOAL={colors:[12,15,20,30,40],mates:[4,6,9,12,15]},TIME={colors:60,mates:180},MATES_AT=[3,3,4,4,4,4];
  // Square Color goes straight to the level its score is worth: 40 the first time is all of them. In Mate in One the later levels have more pieces, so it is one at a time.
  const goalAdd=(k,o,score)=>o.lv>5?o:k==="colors"?(n=>({lv:Math.max(o.lv,n),b:n>5?0:Math.max(o.b,score)}))(1+GOAL.colors.filter(x=>score>=x).length):score>=GOAL[k][o.lv-1]?{...o,lv:o.lv+1,b:0}:{...o,b:Math.max(o.b,score)};
  // Mate in One was 1 minute until 2026-12-29 (2, 3, 4, 5, 6 at the end). A level saved then has no t: it is kept, and goes up if its best minute was enough. The best starts again, as 1 minute and 3 minutes do not compare.
  const reached=(k,o)=>k!=="mates"||o.t===TIME.mates?o:{lv:o.lv<6&&o.b>=o.lv+1?o.lv+1:o.lv,b:0,t:TIME.mates};
  const goal=(k,o)=>o.lv>5?is(6,1):is(o.lv,o.b/GOAL[k][o.lv-1]);
  // Deep Visualization, Stepping Stone, Blindfold Puzzles and Opponent’s Resource let you pick any level, so picking one is not enough: it is the highest level with something solved, and how much of it is. N: [solved, of] for each level.
  const solved=N=>{const all=([a,b])=>a>=b,i=N.findLastIndex(([a])=>a>0);return{...N.every(all)?{lv:N.length,p:1,max:true}:i<0?is(1,0):all(N[i])&&i<N.length-1?is(i+2,0):is(i+1,Math.min(.99,N[i][0]/N[i][1]))}};
  // The level to pass in each drill for each cohort group, for the goals on the training plan (not shown in the drills); 0: the drill comes later. A drill is added in every group up to 1600–2000. Guides only, nothing is locked.
  // Passed: that level is finished, or a higher one is. In the drills where any level can be picked (all: which are finished), being on a higher level is not enough.
  const COHORTS=["0–400","400–800","800–1200","1200–1600","1600–2000","2000–2400","2400+"],AIM={colors:[1,2,3,5,5,5,5],vision:[1,2,3,5,5,5,5],frozen:[0,1,2,3,4,4,4],puzzles:[0,0,1,2,3,4,5],resource:[0,0,0,2,3,4,5],games:[0,0,0,0,1,2,3]};
  const key=g=>[g[0],g[1],g[2],g[5]].join("|");
  // Stepping Stone: 30 sets in each of 4 levels, 1 to 4 moves before the tactic (frozen/sets.js), 4 of 5 right passes one.
  // For a few hours on 2026-12-29 it had 6 levels of 4 stages, with the moves as the stages. The sets are the same ones, so what was done moves to its new number, once.
  try{if(!read("frozen-board","moves",0)){const put=(k,v)=>localStorage.setItem("frozen-board:"+k,JSON.stringify(v)),to=(n,k)=>({n:Math.floor((k-1)/9)+1,k:(n-1)*9+(k-1)%9+1}),all=o=>Object.fromEntries(Object.entries(o).map(([id,v])=>{const m=to(...id.split("-").map(Number));return[m.n+"-"+m.k,v]}));
    const S=read("frozen-board","sets"),H=read("frozen-board","halfway"),X=read("frozen-board","next"),L=read("frozen-board","sessions",[]);
    if(S)put("sets",all(S));if(H)put("halfway",all(H));if(X)put("next",to(X.n,X.k));if(L.some(s=>s.n))put("sessions",L.map(s=>s.n?{...s,...to(s.n,s.k)}:s));put("moves",1)}}catch(e){}
  // Its stages had 9 sets until 2026-12-30. The first 5 stay and get new numbers, once. A set cleared among the other 4 takes the place of one not cleared yet in its stage. sets9: how it was.
  try{if(!read("frozen-board","fives",0)){const put=(k,v)=>localStorage.setItem("frozen-board:"+k,JSON.stringify(v)),num=k=>(k-1)%9<5?Math.floor((k-1)/9)*5+(k-1)%9+1:0;
    const S=read("frozen-board","sets"),H=read("frozen-board","halfway"),X=read("frozen-board","next"),L=read("frozen-board","sessions",[]),N={},left=[],half={};
    if(S){for(const [id,v] of Object.entries(S)){const [n,k]=id.split("-").map(Number);if(num(k))N[n+"-"+num(k)]=v;else if(v.c>3)left.push([n,Math.floor((k-1)/9)*5,v])}
      for(const [n,g,v] of left)for(let k=g+1;k<=g+5;k++)if(!(N[n+"-"+k]?.c>3)){N[n+"-"+k]=v;break}put("sets9",S);put("sets",N)}
    if(H){for(const [id,v] of Object.entries(H)){const [n,k]=id.split("-").map(Number);if(num(k))half[n+"-"+num(k)]=v}put("halfway",half)}
    if(X)put("next",{n:X.n,k:num(X.k)||Math.min(30,Math.floor((X.k-1)/9)*5+6)});if(L.some(s=>s.n))put("sessions",L.map(s=>s.n?{...s,k:num(s.k)}:s));put("fives",1)}}catch(e){}
  const frozen=R=>solved([1,2,3,4].map(n=>[Object.keys(R).filter(k=>k.startsWith(n+"-")&&R[k].c>3).length,30]));
  const games=(G,D)=>solved(G.map(A=>[A.filter(g=>D[key(g)]?.[0]>1).length,A.length]));
  return{COHORTS,AIM,GOAL,TIME,MATES_AT,goalAdd,reached,goal,NEED,TIMES,visionAdd,vision,frozen,solved,games,
    saved:{colors:()=>goal("colors",read("square-color","level",{lv:1,b:0})),mates:()=>goal("mates",reached("mates",read("mate-one","level",{lv:1,b:0}))),vision:()=>vision(read("piece-vision","level",{lv:1,n:0})),frozen:()=>frozen(read("frozen-board","sets",{})),
      games:G=>games(G,read("follow-game","done",{}))}}})();
