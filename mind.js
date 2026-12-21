'use strict';

// The guessing engine. It keeps a probability for every character, asks the
// question expected to remove the most doubt, and allows for wrong answers.
const Mind=(()=>{
 const ANSWERS=['yes','probably','unknown','probably not','no'];
 // How likely each answer is when a trait is true, debatable or false.
 const LIKELY=[[.74,.14,.06,.03,.03],[.24,.20,.16,.19,.21],[.03,.03,.06,.15,.73]];
 const chance=(value,answer)=>{
  const t=2*(1-value),i=Math.min(1,Math.floor(t));
  return LIKELY[i][answer]+(LIKELY[i+1][answer]-LIKELY[i][answer])*(t-i);
 };
 function parse(text,groups,tags){
  return text.trim().split('\n').map(line=>{
   const [name,traits]=line.split('|'),values={};
   const add=list=>{for(const raw of list.split(' ')){
    if(raw[0]==='@'){
     if(!groups[raw.slice(1)])throw Error('Unknown group '+raw);
     add(groups[raw.slice(1)]);continue;
    }
    const maybe=raw[0]==='~',tag=maybe?raw.slice(1):raw;
    if(!tags.includes(tag))throw Error('Unknown trait '+raw+' for '+name);
    values[tag]=maybe?.5:1;
   }};
   add(traits);
   // “Alive today” has no clear answer for someone who never lived.
   if(!values.real)values.alive??=.5;
   return {name,values};
  });
 }
 // memory: {people:[{name,values}],notes:{name:{tag:[sum,count]}}}
 function create(people,questions,memory={people:[],notes:{}},random=Math.random){
  const tags=Object.keys(questions);
  const all=[...people,...memory.people];
  const table=all.map(({name,values})=>tags.map(tag=>{
   const base=values[tag]??0,note=memory.notes[name]?.[tag];
   // Answers from earlier rounds nudge the built-in value.
   return note?(base*3+note[0])/(3+note[1]):base;
  }));
  // Likelihoods never change during a round, so work out their entropy once.
  const odds=table.map(row=>row.map(v=>LIKELY[0].map((_,a)=>chance(v,a))));
  const certain=odds.map(row=>row.map(l=>l.reduce((n,p)=>n+p*Math.log2(p),0)));
  const steps=[],rejected=new Set();
  function belief(){
   const p=table.map((_,e)=>rejected.has(e)?0:steps.reduce((v,s)=>v*odds[e][s.tag][s.answer],1));
   const sum=p.reduce((a,b)=>a+b,0);
   return sum>0?p.map(v=>v/sum):p;
  }
  function next(){
   const p=belief(),asked=new Set(steps.map(s=>s.tag)),scores=[];
   for(let q=0;q<tags.length;q++){
    if(asked.has(q))continue;
    let gain=0;
    const total=[0,0,0,0,0];
    for(let e=0;e<p.length;e++){
     if(p[e]<1e-7)continue;
     const l=odds[e][q];
     gain+=p[e]*certain[e][q];
     for(let a=0;a<5;a++)total[a]+=p[e]*l[a];
    }
    for(const t of total)if(t>0)gain-=t*Math.log2(t);
    scores.push({q,gain});
   }
   if(!scores.length)return null;
   scores.sort((a,b)=>b.gain-a.gain);
   // Vary the opening among questions that are nearly as good.
   const close=scores.filter(s=>s.gain>scores[0].gain*(steps.length<4?.86:.97)).slice(0,4);
   const pick=close[Math.floor(random()*close.length)];
   return {tag:tags[pick.q],text:questions[tags[pick.q]],gain:pick.gain};
  }
  function best(){
   const p=belief();
   let e=0;
   for(let i=1;i<p.length;i++)if(p[i]>p[e])e=i;
   return {name:all[e].name,chance:p[e]};
  }
  return {
   next,best,
   answer:(tag,answer)=>steps.push({tag:tags.indexOf(tag),answer}),
   undo(){const s=steps.pop();return s&&tags[s.tag]},
   reject(name){rejected.add(all.findIndex(p=>p.name===name))},
   get count(){return steps.length},
   get alive(){return belief().some(v=>v>0)},
   steps:()=>steps.map(s=>({tag:tags[s.tag],value:1-s.answer/4,known:s.answer!==2})),
   names:()=>all.map(p=>p.name)
  };
 }
 const same=(a,b)=>a.trim().toLowerCase()===b.trim().toLowerCase();
 // Learn from a finished round. A new character starts from the answers given.
 function learn(memory,people,tags,name,steps){
  name=name.trim().replace(/\s+/g,' ').slice(0,60);
  if(!name)return null;
  const known=[...people,...memory.people].find(p=>same(p.name,name));
  if(known){
   const notes=Object.hasOwn(memory.notes,known.name)?memory.notes[known.name]:memory.notes[known.name]={};
   for(const {tag,value,known:sure} of steps)if(sure){
    const n=notes[tag]||=[0,0];
    if(n[1]>=12){n[0]*=.75;n[1]*=.75}
    n[0]+=value;n[1]++;
   }
   return {name:known.name,added:false};
  }
  // Traits that never came up stay undecided until a later round.
  const values=Object.fromEntries(tags.map(t=>[t,.3]));
  for(const {tag,value} of steps)values[tag]=value;
  memory.people.push({name,values});
  if(memory.people.length>150)memory.people.shift();
  return {name,added:true};
 }
 // Guess when sure, or when another question would hardly help. Each miss
 // earns a few more questions before the next attempt.
 function ready(mind,guesses){
  const {chance}=mind.best(),n=mind.count;
  return n>=5&&chance>.88||n>=18+4*guesses&&chance>.45||n>=24+3*guesses;
 }
 return {ANSWERS,parse,create,learn,ready};
})();
if(typeof module!=='undefined')module.exports=Mind;
