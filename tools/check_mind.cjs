'use strict';
// Play the guessing game against simulated people. Run node tools/check_mind.cjs.
const assert=require('node:assert/strict');
const Mind=require('../mind.js');
const {QUESTIONS,GROUPS,PEOPLE}=require('../people.js');
const tags=Object.keys(QUESTIONS),people=Mind.parse(PEOPLE,GROUPS,tags);
let seed=11;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
assert.equal(new Set(people.map(p=>p.name.toLowerCase())).size,people.length);
for(const tag of tags)assert(people.some(p=>p.values[tag]===1),'Nobody has '+tag);
const twins=new Map();
for(const p of people){
 const key=tags.map(t=>p.values[t]??0).join();
 assert(!twins.has(key),p.name+' is identical to '+twins.get(key));
 twins.set(key,p.name);
}
// slips: how often the player gives the opposite answer or shrugs.
function play(person,slips,memory){
 const mind=Mind.create(people,QUESTIONS,memory,random);
 let guesses=0;
 while(true){
  const top=mind.best();
  if(mind.count>=30||Mind.ready(mind,guesses)){
   guesses++;
   if(top.name===person.name)return {won:true,count:mind.count,guesses};
   if(guesses===3)return {won:false,count:mind.count,mind};
   mind.reject(top.name);
  }
  const q=mind.next();
  if(!q)return {won:false,count:mind.count,mind};
  const v=person.values[q.tag]??0;
  let answer=v===1?0:v===0?4:1+Math.floor(random()*3);
  if(random()<slips)answer=random()<.5?2:4-answer;
  mind.answer(q.tag,answer);
 }
}
for(const [label,slips,floor] of [['Perfect answers',0,.97],['One in ten wrong or unsure',.1,.8]]){
 const games=people.map(p=>({p,...play(p,slips)}));
 const rate=games.filter(g=>g.won).length/games.length;
 const mean=games.reduce((n,g)=>n+g.count,0)/games.length;
 console.log(label+':',(100*rate).toFixed(1)+'% guessed,',mean.toFixed(1),'questions,',
  games.filter(g=>g.guesses===1).length,'of',games.length,'first time.');
 if(process.argv[2])console.log('  missed:',games.filter(g=>!g.won).map(g=>g.p.name).join(', '));
 assert(rate>=floor);
}
// Teach somebody new, then check that the next round finds them.
const memory={people:[],notes:{}};
const friend={name:'My neighbour',values:{real:1,human:1,alive:1,beard:1,cook:1,vehicle:1,glasses:1}};
let taught=0;
for(let i=0;i<4;i++){
 const game=play(friend,0,memory);
 if(game.won){taught++;continue}
 Mind.learn(memory,people,tags,friend.name,game.mind.steps());
}
assert(taught>=2);
assert.equal(Mind.learn(memory,people,tags,'  ',[]),null);
Mind.learn(memory,people,tags,'batman',[{tag:'cape',value:0,known:true}]);
assert.deepEqual(memory.notes.Batman.cape,[0,1]);
console.log('New characters are remembered.',people.length,'built in,',tags.length,'questions.');
