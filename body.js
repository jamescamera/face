'use strict';

// The lanky full figure. Its limbs are a chain of points joined by rods, pulled
// upright by springs, so tilting the phone, dragging a hand or a poke all push
// the same simulation. The skeleton then follows the points. The mesh comes
// from tools/build_body.py and the head is the live portrait.
const BODY_VIEW={distance:6.5,near:1.2,far:14,span:3.5,range:1.9,grain:3.2,centre:'origin',lift:0};
const vec={
 add:(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],
 sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
 mix:(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k],
 dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 unit:a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]},
 gap:(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
};
// Rotations are three column vectors.
const spinTo={
 one:[[1,0,0],[0,1,0],[0,0,1]],
 on:(R,v)=>[R[0][0]*v[0]+R[1][0]*v[1]+R[2][0]*v[2],R[0][1]*v[0]+R[1][1]*v[1]+R[2][1]*v[2],R[0][2]*v[0]+R[1][2]*v[1]+R[2][2]*v[2]],
 times:(A,B)=>B.map(c=>spinTo.on(A,c)),
 flip:R=>[0,1,2].map(i=>[R[0][i],R[1][i],R[2][i]]),
 about(axis,a){const c=Math.cos(a),s=Math.sin(a),[x,y,z]=axis,t=1-c;
  return [[t*x*x+c,t*x*y+s*z,t*x*z-s*y],[t*x*y-s*z,t*y*y+c,t*y*z+s*x],[t*x*z+s*y,t*y*z-s*x,t*z*z+c]]},
 // The smallest turn from one direction to another.
 between(a,b){
  const d=vec.dot(a,b),n=vec.cross(a,b),l=Math.hypot(...n);
  if(l<1e-6)return d>0?spinTo.one:spinTo.about(vec.unit(vec.cross(a,Math.abs(a[0])<.9?[1,0,0]:[0,0,1])),Math.PI);
  return spinTo.about([n[0]/l,n[1]/l,n[2]/l],Math.atan2(l,d));
 },
 frame(up,right){const y=vec.unit(up),z=vec.unit(vec.cross(right,y));return [vec.cross(y,z),y,z]},
 mix(A,B,k){return spinTo.frame(vec.mix(A[1],B[1],k),vec.mix(A[0],B[0],k))}
};

// --- Physics ---------------------------------------------------------------
// No drawing in here, so tools/check_body.cjs can run it on its own.
function createPuppet(names,rest){
 const J=Object.fromEntries(names.map((n,i)=>[n,rest[i]]));
 const {add,sub,mix,gap}=vec;
 // name: joint, pull upright, share of the lean, inverse weight
 const POINTS={
  hips:['hips',32],hipL:['left_leg',32],hipR:['right_leg',32],mid:['spine_2',19],neck:['neck',10.5],
  shoulderL:['left_arm',10.5],shoulderR:['right_arm',10.5],head:['head',8],crown:[add(J.head,[0,.27,.02]),8],
  elbowL:['left_elbow',0],handL:['left_hand',0],tipL:['left_hand_middle_3',0],
  elbowR:['right_elbow',0],handR:['right_hand',0],tipR:['right_hand_middle_3',0],
  kneeL:['left_knee',55],footL:['left_foot',0],kneeR:['right_knee',55],footR:['right_foot',0]
 };
 const p={},order=Object.keys(POINTS);
 for(const [k,[at,pull]] of Object.entries(POINTS)){
  const home=typeof at==='string'?J[at].slice():at;
  p[k]={x:home.slice(),was:home.slice(),home,pull,w:1,name:k};
 }
 // Let the arms start out hanging rather than in the model's A-pose.
 for(const s of ['L','R']){
  const q=s==='L'?1:-1,a=p['shoulder'+s].home;let from=a;
  for(const k of ['elbow','hand','tip']){
   const q0=p[k+s],before=k==='elbow'?a:k==='hand'?p['elbow'+s].bind:p['hand'+s].bind;
   q0.bind=q0.home;const l=gap(q0.bind,before);
   from=add(from,vec.unit([q*(k==='elbow'?.16:.04),-1,k==='elbow'?-.02:.16]),l);
   q0.home=from;q0.x=from.slice();q0.was=from.slice();
  }
 }
 for(const k of order)p[k].bind||=p[k].home;
 const rods=[];
 const rod=(a,b,stiff=1)=>rods.push({a:p[a],b:p[b],l:gap(p[a].bind,p[b].bind),stiff,arm:/^(shoulder|elbow)[LR](elbow|hand)/.test(a+b)&&a.slice(-1),leg:/^(hip|knee)[LR](knee|foot)/.test(a+b)&&a.slice(-1)});
 for(const s of ['L','R']){
  rod('hips','hip'+s);rod('mid','hip'+s);rod('mid','shoulder'+s);rod('neck','shoulder'+s);
  rod('shoulder'+s,'elbow'+s,.75);rod('elbow'+s,'hand'+s,.75);rod('hand'+s,'tip'+s);
  rod('hip'+s,'knee'+s);rod('knee'+s,'foot'+s);
 }
 rod('hipL','hipR');rod('shoulderL','shoulderR');rod('hips','mid');rod('mid','neck');rod('neck','head',.8);rod('head','crown');
 // Weak braces let the waist bend but not wring.
 for(const s of ['L','R'])for(const o of ['L','R'])rod('shoulder'+s,'hip'+o,.07);
 // Joints fold only so far.
 const props=[];
 const prop=(a,b,k)=>props.push({a:p[a],b:p[b],l:k*gap(p[a].bind,p[b].bind)});
 prop('hips','neck',.72);prop('mid','head',.72);prop('neck','crown',.8);
 for(const s of ['L','R']){prop('hip'+s,'foot'+s,.34);prop('shoulder'+s,'hand'+s,.3);prop('elbow'+s,'tip'+s,.62);prop('hips','knee'+s,.55)}
 const feet=['L','R'].map(s=>({s,ankle:p['foot'+s],hip:p['hip'+s],knee:p['knee'+s],planted:true,step:null,flat:1,
  length:gap(p['hip'+s].bind,p['knee'+s].bind)+gap(p['knee'+s].bind,p['foot'+s].bind)}));
 const S={points:p,feet,support:1,stand:[0,0],g:[0,-1,0],held:new Map(),walls:{x:2,top:3.4},time:0,shock:0,landed:0,brace:false,fly:null,reach:{L:1,R:1},stride:{L:1,R:1}};
 // Extension has its own inertia. A tug should stretch the sleeve first,
 // carry his weight second, then let the cuff spring past its resting point.
 const elastic=[];
 for(const {s,length} of feet){
  const shoulder=p['shoulder'+s],elbow=p['elbow'+s],hand=p['hand'+s];
  elastic.push({s,from:shoulder,end:hand,tip:p['tip'+s],span:gap(shoulder.bind,elbow.bind)+gap(elbow.bind,hand.bind),ratio:S.reach,max:2.6,v:0},
   {s,from:p['hip'+s],end:p['foot'+s],span:length,ratio:S.stride,max:1.68,v:0});
 }
 function stretch(dt){
  for(const band of elastic){
   const {s,from,span,tip,ratio}=band;
   let goal=1;
   for(const h of S.held.values()){
    if(h.point!==band.end&&h.point!==tip)continue;
    const length=gap(h.goal,from.home)-(h.point===tip?gap(tip.bind,band.end.bind):0);
    goal=clamp(1+(length/span-1)*.82,1,band.max);
    // Do not pass a discontinuous pointer jump through the shoulder.
    if(goal>ratio[s])ratio[s]+=(goal-ratio[s])*.55;
    if(goal>1)break;
   }
   const pull=goal>ratio[s];
   band.v+=((goal-ratio[s])*(pull?1500:340)-band.v*(pull?58:20))*dt;
   ratio[s]=clamp(ratio[s]+band.v*dt,.9,band.max);
   if(Math.abs(ratio[s]-1)<.0005&&Math.abs(band.v)<.006&&goal===1){ratio[s]=1;band.v=0}
  }
 }
 S.relax=()=>{for(const b of elastic){b.ratio[b.s]=1;b.v=0}};
 const floorOf=q=>q.name.startsWith('foot')?p.footL.bind[1]:q.name==='crown'?.1:.065;
 function plant(f){f.planted=true;f.step=null;f.ankle.x[1]=f.ankle.was[1]=f.ankle.bind[1]}
 // In the air his body follows S.fly, and everything loose trails behind it.
 // The origin moves with him, so S.g holds the forces he feels.
 const BODY=['hips','hipL','hipR','mid','neck','shoulderL','shoulderR','head','crown'];
 function soar(dt){
  const F=S.fly,G=9.8;S.time+=dt;S.support=0;
  const c=Math.cos(F.angle),s=Math.sin(F.angle),a=Math.cos(F.turn),b=Math.sin(F.turn);
  for(const k of order){
   const q=p[k],body=BODY.includes(k),keep=Math.exp(-dt*(body?7:1.5)),acc=S.g.map(v=>v*G*(body?.3:1));
   if(k.startsWith('knee'))acc[2]+=5;
   if(k.startsWith('elbow'))acc[2]-=2;
   const v=[0,1,2].map(i=>clamp((q.x[i]-q.was[i])*keep,-16*dt,16*dt));
   q.was=q.x;q.x=add(add(q.x,v),acc,dt*dt);
   if(!body)continue;
   const o=sub(q.home,F.centre),x=a*o[0]+b*o[2],z=a*o[2]-b*o[0];
   const to=add(F.centre,[c*x-s*o[1],s*x+c*o[1],z]),move=sub(to,q.x).map(d=>d*(1-Math.exp(-dt*(/^(hip|mid)/.test(k)?20:48))));
   q.x=add(q.x,move);q.was=add(q.was,move);
  }
  link();
  for(const k of order)if(Math.abs(p[k].x[2])>.8)p[k].x[2]=Math.sign(p[k].x[2])*.8;
  for(const f of feet){f.planted=false;f.step=null;f.flat*=Math.exp(-dt*14)}
 }
 // The body stops or starts sharply and the limbs do not.
 S.jolt=v=>{for(const k of order)if(!BODY.includes(k))p[k].was=add(p[k].was,v,1/120)};
 function tick(dt){
  if(S.fly){soar(dt);return}
  S.time+=dt;
  if(!S.brace)stretch(dt);
  const t=S.time,busy=[...S.held.values()].map(h=>h.point);
  // Braced, he stays on his feet however he is posed.
  const grounded=S.brace?2:feet.filter(f=>f.planted||f.step).length;
  const lifted=busy.length&&!grounded;
  S.support=clamp(S.support+(grounded?1.5:-9)*dt,0,1);
  const up=S.support*S.support;
  // Follow a pull with small steps, then wander back to the middle.
  const hips=p.hips.x,dx=hips[0]-S.stand[0],dz=hips[2]-p.hips.home[2]-S.stand[1],d=Math.hypot(dx,dz);
  if(!S.brace&&busy.length&&d>.30||!grounded){const k=grounded?Math.min(1,(d-.30)/d,1.5*dt/d):1;S.stand[0]+=dx*k;S.stand[1]+=dz*k}
  else if((!busy.length||S.brace)&&S.support>.9){const l=Math.hypot(...S.stand);if(l>.001){const k=Math.min(1,.55*dt/l);S.stand[0]-=S.stand[0]*k;S.stand[1]-=S.stand[1]*k}}
  for(const f of feet){
   if(busy.includes(f.ankle)){f.planted=false;f.step=null;continue}
   const goal=[f.ankle.bind[0]+S.stand[0],f.ankle.bind[1],f.ankle.bind[2]+S.stand[1]],a=f.ankle.x;
   const reach=gap(f.hip.x,a)/(f.length*S.stride[f.s]),other=feet.find(o=>o!==f);
   if(f.step){
    const e=f.step;e.t=Math.min(1,e.t+dt/.30);
    const k=e.t*e.t*(3-2*e.t);
    const at=mix(e.from,goal,k);at[1]+=.11*Math.sin(Math.PI*e.t);
    f.ankle.was=a.slice();f.ankle.x=at;
    if(e.t===1)plant(f);
    if(gap(f.hip.x,f.ankle.x)/f.length>1.12&&S.support<.6)f.step=null;
   }else if(f.planted){
    const rising=(f.hip.x[1]-f.hip.was[1])/dt;
    if(!S.brace&&(reach>1.09||reach>1.0&&rising>2.4))f.planted=false;
    else if(!other.step&&Math.hypot(a[0]-goal[0],a[2]-goal[2])>(busy.length?.16:.07))f.step={t:0,from:a.slice()};
   }else if(a[1]<=f.ankle.bind[1]+.004&&reach<1.02&&!lifted){
    if(!other.planted&&S.support<.1){S.landed=t;S.shock=Math.max(S.shock,.7)}
    plant(f);
   }else if(S.brace||!busy.length&&other.planted&&a[1]<.7)f.step={t:0,from:a.slice()};
  }
  const G=9.8,g=S.g;
  for(const k of order){
   const q=p[k],f=k.startsWith('foot')&&feet[k==='footL'?0:1];
   if(f&&(f.planted||f.step))continue;
   const posed=S.brace&&k.startsWith('knee'),hold=q.pull?up:0;
   // While he stands, his shoulders also carry the weight of the arms.
   const acc=[G*g[0],G*(g[1]+hold*(k.startsWith('shoulder')?4.4:1)),G*g[2]*.7];
   if(q.pull&&!posed){
    const breath=.006*Math.sin(t*1.7),wide=q.pull<20?1:.4;
    const sway=.030*Math.sin(t*.61)*wide+.012*Math.sin(t*1.37+1)*wide;
    const at=[q.home[0]+S.stand[0]+sway,q.home[1]+(wide===1?breath:0)-.012,q.home[2]+S.stand[1]];
    for(let i=0;i<3;i++)acc[i]+=(at[i]-q.x[i])*q.pull*up*(i===1?4:1);
   }else if(k.startsWith('hand'))acc[2]+=.7*up;
   if(k.startsWith('elbow'))acc[2]-=.7*up;
   if(k.startsWith('knee')&&!posed)acc[2]+=1.2*up;
   const keep=Math.exp(-dt*(S.brace?6:q.pull?1.9:1.35)),v=[0,0,0];
   for(let i=0;i<3;i++)v[i]=clamp((q.x[i]-q.was[i])*keep,-14*dt,14*dt);
   q.was=q.x;q.x=add(add(q.x,v),acc,dt*dt);
  }
  if(S.brace)for(const f of feet){bend('shoulder','elbow','hand',f.s,.8,-1,busy);bend('hip','knee','foot',f.s,.7,1,busy)}
  link();
  // Keep the arms outside the jumper and everything inside the screen.
  for(const s of ['L','R'])for(const k of ['elbow','hand','tip']){
   const q=p[k+s];
   push(q,p.neck.x,p.hips.x,k==='elbow'?.205:.19);
   push(q,p['hip'+s].x,p['knee'+s].x,.135);
  }
  for(const k of order){
   const q=p[k],low=floorOf(q);
   if(q.x[1]<low){
    if(q.was[1]-q.x[1]>2.5*dt&&S.support<.3)S.shock=1;
    q.x[1]=low;q.was[1]=low;for(const i of [0,2])q.was[i]+=(q.x[i]-q.was[i])*.3;
   }
   if(q.name.startsWith('foot'))continue;
   for(const [i,edge] of [[0,S.walls.x],[1,S.walls.top]]){
    const over=Math.abs(q.x[i])-edge;
    if(over>0&&(i===0||q.x[1]>0)){const v=q.x[i]-q.was[i];q.x[i]-=Math.sign(q.x[i])*over;q.was[i]=q.x[i]+v*.35}
   }
   if(Math.abs(q.x[2])>.9)q.x[2]=Math.sign(q.x[2])*.9;
  }
  S.shock=Math.max(0,S.shock-dt*.9);
  for(const f of feet)f.flat+=((f.planted?1:f.step?.75:0)-f.flat)*(1-Math.exp(-dt*14));
 }
 // While he is being posed, elbows and knees always settle the same way, so
 // the shape depends on where his hands and feet are and not on how they got there.
 function bend(a,m,b,s,out,down,busy){
  const A=p[a+s],M=p[m+s],B=p[b+s];
  if(busy.includes(M)||m==='elbow'&&!busy.includes(B))return;
  const u=gap(A.bind,M.bind),v=gap(M.bind,B.bind),d=sub(B.x,A.x),l=clamp(Math.hypot(d[0],d[1]),.05,u+v-1e-4);
  const n=[d[0]/l,d[1]/l],k=(u*u-v*v+l*l)/(2*l),h=Math.sqrt(Math.max(0,u*u-k*k)),side=(s==='L'?1:-1)*out;
  const q=Math.sign(-n[1]*side+n[0]*down)||1,t=clamp((h-.24)/.32,0,1),wide=h*t*t*(3-2*t);
  // A slight bend goes in depth, where it does not change his outline.
  const goal=[A.x[0]+n[0]*k-n[1]*q*wide,A.x[1]+n[1]*k+n[0]*q*wide,A.x[2]+d[2]*k/l+Math.sqrt(h*h-wide*wide)*(m==='knee'?1:-1)];
  const move=sub(goal,M.x).map(x=>x*.18);
  M.x=add(M.x,move);M.was=add(M.was,move);
  if(m!=='elbow')return;
  // Hands carry on in line with the forearm.
  const T=p['tip'+s],flick=sub(add(B.x,vec.unit(sub(B.x,M.x)),gap(B.bind,T.bind)),T.x).map(x=>x*.10);
  T.x=add(T.x,flick);T.was=add(T.was,flick);
 }
 function link(){
  for(let n=0;n<9;n++){
   for(const {point,goal} of S.held.values())point.x=mix(point.x,goal,.5);
   for(const r of rods){
    const d=sub(r.b.x,r.a.x),l=Math.hypot(...d)||1e-6,wa=weight(r.a),wb=weight(r.b);
    if(wa+wb===0)continue;
    const k=(l-r.l*(r.arm?S.reach[r.arm]:r.leg?S.stride[r.leg]:1))/l*r.stiff/(wa+wb);
    r.a.x=add(r.a.x,d,k*wa);r.b.x=add(r.b.x,d,-k*wb);
   }
   for(const r of props){
    const d=sub(r.b.x,r.a.x),l=Math.hypot(...d)||1e-6,wa=weight(r.a),wb=weight(r.b);
    if(l>=r.l||wa+wb===0)continue;
    const k=(l-r.l)/l*.5/(wa+wb);
    r.a.x=add(r.a.x,d,k*wa);r.b.x=add(r.b.x,d,-k*wb);
   }
  }
 }
 function weight(q){
  for(const h of S.held.values())if(h.point===q)return .04;
  if(q===p.footL)return feet[0].planted||feet[0].step?0:1;
  if(q===p.footR)return feet[1].planted||feet[1].step?0:1;
  return q.name.startsWith('tip')?1.4:1;
 }
 function push(q,a,b,r){
  const ab=sub(b,a),k=clamp(vec.dot(sub(q.x,a),ab)/(vec.dot(ab,ab)||1),0,1),c=add(a,ab,k),d=sub(q.x,c),l=Math.hypot(...d);
  if(l<r&&l>1e-5)q.x=add(q.x,d,(r-l)/l*.35);
 }
 let left=0;
 S.step=dt=>{left=Math.min(left+dt,.1);while(left>=1/120){tick(1/120);left-=1/120}};
 S.speed=()=>order.reduce((m,k)=>Math.max(m,gap(p[k].x,p[k].was)),0)*120;
 S.kick=(q,v)=>{q.was=sub(q.x,v.map(x=>x/120))};
 return S;
}

// --- Skeleton --------------------------------------------------------------
// Turn the points into one matrix per joint, written as three rows of four.
function createSkeleton(names,rest,parents){
 const {add,sub,mix,unit,gap}=vec,id=Object.fromEntries(names.map((n,i)=>[n,i]));
 const R0=n=>rest[id[n]],out=new Float32Array(names.length*12);
 const base=(up,right)=>spinTo.flip(spinTo.frame(up,right));
 const pelvis0=base(sub(R0('spine_2'),R0('hips')),sub(R0('left_leg'),R0('right_leg')));
 const chest0=base(sub(R0('neck'),R0('spine_2')),sub(R0('left_arm'),R0('right_arm')));
 function set(name,at,R,axis=null,stretch=1){
  const i=id[name],o=rest[i];let M=R;
  if(axis&&Math.abs(stretch-1)>1e-3){
   // Stretch along the bone and thin it a little, like rubber.
   const thin=1/Math.sqrt(stretch);
   M=R.map((c,k)=>add([c[0]*thin,c[1]*thin,c[2]*thin],spinTo.on(R,axis),(stretch-thin)*axis[k]));
  }
  const t=sub(at,spinTo.on(M,o));
  for(let r=0;r<3;r++){out[i*12+r*4]=M[0][r];out[i*12+r*4+1]=M[1][r];out[i*12+r*4+2]=M[2][r];out[i*12+r*4+3]=t[r]}
 }
 // Point a bone from one joint to the next. In the air, arms stretch like rubber.
 let most=1.6;
 function bone(name,end,at,to,parent){
  const axis=unit(sub(R0(end),R0(name))),R=spinTo.times(spinTo.between(spinTo.on(parent,axis),unit(sub(to,at))),parent);
  set(name,at,R,axis,clamp(gap(at,to)/gap(R0(name),R0(end)),.75,most));
  return R;
 }
 const twist=(R,from,to,a)=>spinTo.times(R,spinTo.about(unit(sub(R0(to),R0(from))),a));
 const fingers={};
 for(const s of ['left','right']){
  const at=n=>R0(s+'_hand_'+n),wrist=R0(s+'_hand');
  const across=unit(sub(at('index_1'),at('pinky_1'))),along=unit(sub(at('middle_1'),wrist));
  // The fingers curl towards the thumb's side of the palm.
  let palm=unit(vec.cross(across,along));
  if(vec.dot(palm,sub(at('thumb_4'),at('index_1')))<0)palm=palm.map(v=>-v);
  fingers[s]=['thumb','index','middle','ring','pinky'].map((f,k)=>({k,joints:[1,2,3,4].map(i=>s+'_hand_'+f+'_'+i),
   axis:unit(vec.cross(unit(sub(at(f+'_4'),at(f+'_2'))),palm))}));
 }
 return {out,update(S,head,curl,headScale=1){
  most=S.fly?4.5:Math.max(1.6,S.reach.L+.1,S.reach.R+.1,S.stride.L+.1,S.stride.R+.1);
  const p=S.points,x=k=>p[k].x;
  const pelvis=spinTo.times(spinTo.frame(sub(x('mid'),x('hips')),sub(x('hipL'),x('hipR'))),pelvis0);
  const chest=spinTo.times(spinTo.frame(sub(x('neck'),x('mid')),sub(x('shoulderL'),x('shoulderR'))),chest0);
  const middle=spinTo.mix(pelvis,chest,.5);
  const between=(n,a,Ra,A,b,Rb,B)=>mix(add(x(a),spinTo.on(Ra,sub(R0(n),R0(A)))),add(x(b),spinTo.on(Rb,sub(R0(n),R0(B)))),.5);
  set('hips',x('hips'),pelvis);
  set('spine_1',between('spine_1','hips',pelvis,'hips','mid',middle,'spine_2'),spinTo.mix(pelvis,chest,.25));
  set('spine_2',x('mid'),middle);
  set('spine_3',between('spine_3','mid',middle,'spine_2','neck',chest,'neck'),spinTo.mix(pelvis,chest,.8));
  bone('neck','head',x('neck'),x('head'),chest);
  // Scale about the head joint, retaining the portrait's neck weights.
  const skull=headScale===1?head:head.map(v=>v.map(b=>b*headScale));
  for(const n of ['head','left_eye','right_eye'])set(n,n==='head'?x('head'):add(x('head'),spinTo.on(skull,sub(R0(n),R0('head')))),skull);
  for(const [s,q] of [['left','L'],['right','R']]){
   const collar=add(x('neck'),spinTo.on(chest,sub(R0(s+'_shoulder'),R0('neck'))));
   const c=bone(s+'_shoulder',s+'_arm',collar,x('shoulder'+q),chest);
   const a=bone(s+'_arm',s+'_elbow',x('shoulder'+q),x('elbow'+q),c);
   // Hanging arms turn the palms towards the thighs.
   const e=twist(bone(s+'_elbow',s+'_hand',x('elbow'+q),x('hand'+q),a),s+'_elbow',s+'_hand',(q==='L'?1:-1)*1.15);
   const reach=unit(sub(R0(s+'_hand_middle_3'),R0(s+'_hand')));
   const h=spinTo.times(spinTo.between(spinTo.on(e,reach),unit(sub(x('tip'+q),x('hand'+q)))),e);
   set(s+'_hand',x('hand'+q),h);
   for(const {k,joints,axis} of fingers[s]){
    let R=h,at=x('hand'+q),last=s+'_hand';
    joints.forEach((n,i)=>{
     at=add(at,spinTo.on(R,sub(R0(n),R0(last))));
     R=spinTo.times(R,spinTo.about(axis,(k?curl[q]*(.8+.09*k):curl[q]*.45)*(i===0?.7:i===3?0:1)));
     set(n,at,R);last=n;
    });
   }
   const l=bone(s+'_leg',s+'_knee',x('hip'+q),x('knee'+q),pelvis);
   const k=bone(s+'_knee',s+'_foot',x('knee'+q),x('foot'+q),l);
   const f=S.feet[q==='L'?0:1],sole=spinTo.mix(spinTo.times(k,spinTo.about([1,0,0],.38)),spinTo.one,f.flat);
   set(s+'_foot',x('foot'+q),sole);
   set(s+'_toe_base',add(x('foot'+q),spinTo.on(sole,sub(R0(s+'_toe_base'),R0(s+'_foot')))),spinTo.times(sole,spinTo.about([1,0,0],-.25*(1-f.flat))));
  }
  return out;
 }};
}

// --- Drawing ---------------------------------------------------------------
async function createBody(rig,gnm){
 const file=await fetch('body.bin?v=1');
 if(!file.ok)throw Error('Body unavailable');
 const bytes=await file.arrayBuffer(),size=new DataView(bytes).getUint32(0,true);
 const info=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size))),start=4+size;
 const read=(T,at,n)=>new T(bytes,start+at,n);
 const stretch=(at,n,top)=>Float32Array.from(read(Int16Array,at,n),v=>v/32767*top);
 const buffer=(type,data)=>{const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,data,gl.STATIC_DRAW);return b};
 const attribute=(slot,data,size,type,normal)=>{
  buffer(gl.ARRAY_BUFFER,data);
  gl.vertexAttribPointer(slot,size,type,normal,0,0);gl.enableVertexAttribArray(slot);
 };
 const SURFACES={jumper:-1,hands:-2,trousers:-3,socks:-4,shoe:-5};
 const white=gnm.parts.find(p=>p.surface===9)?.tex;
 const clothes=info.parts.map(part=>{
  const n=part.count,pos=stretch(part.pos,3*n,part.scale),tri=read(Uint16Array,part.tri,part.indices),nrm=new Float32Array(3*n);
  for(let f=0;f<tri.length;f+=3){
   const [a,b,c]=[3*tri[f],3*tri[f+1],3*tri[f+2]];
   const u=[0,1,2].map(i=>pos[b+i]-pos[a+i]),v=[0,1,2].map(i=>pos[c+i]-pos[a+i]),x=vec.cross(u,v);
   for(const k of [a,b,c])for(let i=0;i<3;i++)nrm[k+i]+=x[i];
  }
  const rib=read(Int8Array,part.rib,4*n),vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  attribute(0,pos,3,gl.FLOAT,false);attribute(1,nrm,3,gl.FLOAT,false);attribute(2,rib,4,gl.BYTE,true);
  attribute(3,stretch(part.cloth,3*n,part.extent),3,gl.FLOAT,false);
  attribute(5,read(Uint8Array,part.joints,4*n),4,gl.UNSIGNED_BYTE,false);
  attribute(6,read(Uint8Array,part.weights,4*n),4,gl.UNSIGNED_BYTE,true);
  return {vao,surface:SURFACES[part.name],idx:{count:tri.length,componentType:gl.UNSIGNED_SHORT},indices:tri,
   triangles:buffer(gl.ELEMENT_ARRAY_BUFFER,tri),tex:white,values:[1,1,1,1],count:n};
 });
 // The portrait's neck bends with the new skeleton. Everything else on the head
 // has no weights of its own and falls back to the head joint.
 const skins=gnm.parts.filter(p=>p.surface===5),n=info.head.count;
 if(rig.base.length!==3*n)throw Error('Body does not match the head');
 for(const part of skins){
  gl.bindVertexArray(part.vao);
  attribute(5,read(Uint8Array,info.head.joints,4*n),4,gl.UNSIGNED_BYTE,false);
  attribute(6,read(Uint8Array,info.head.weights,4*n),4,gl.UNSIGNED_BYTE,true);
  attribute(7,read(Int16Array,info.head.shift,3*n),3,gl.SHORT,true);
 }
 const floor={vao:gl.createVertexArray(),surface:-6};
 gl.bindVertexArray(floor.vao);
 attribute(0,new Float32Array([-2,0,-2,2,0,-2,-2,0,2,2,0,2]),3,gl.FLOAT,false);
 gl.bindVertexArray(null);
 const headParts=gnm.parts.filter(p=>p.surface!==9);
 const place=new Float32Array(info.place),identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 const bones=gl.createTexture(),count=info.joints.length;
 gl.bindTexture(gl.TEXTURE_2D,bones);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,3,count);
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
 function upload(data){
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,bones);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,3,count,gl.RGBA,gl.FLOAT,data);
  gl.activeTexture(gl.TEXTURE0);
 }
 const fallback=()=>{gl.vertexAttrib4f(5,info.joints.indexOf('head'),0,0,0);gl.vertexAttrib4f(6,1,0,0,0);gl.vertexAttrib3f(7,0,0,0)};
 const middle=info.height/2;
 const shader=buildProgram(BODY_VIEW);
 const shade=createOcclusion({...BODY_VIEW,live:2048,bake:1024,matrix:part=>part.surface<0?identity:place,
  prepare(c,centre=[0,middle,0]){
   gl.uniform3fv(c.loc('centre'),centre);gl.uniform1i(c.loc('bones'),3);gl.uniform1f(c.loc('shiftScale'),info.head.scale);
  }});
 const still=new Float32Array(count*12);
 for(let i=0;i<count;i++)still[i*12]=still[i*12+5]=still[i*12+10]=1;
 fallback();upload(still);
 const ao=shade.bake([...clothes,...skins],null,clothes.map(part=>({part,count:part.count})));

 const puppet=createPuppet(info.joints,info.rest),skeleton=createSkeleton(info.joints,info.rest,info.parents);
 const P=puppet.points,look={x:0,y:0,z:0,vx:0,vy:0,vz:0,toX:0,toY:0},curl={L:.30,R:.30};
 const shapes=Object.fromEntries(CONTROLS.map(([label,a,b])=>[label,b?[b,a]:[a,{}]]));
 const FACES={
  strain:{'Puff cheeks':.96,'Brows down':.52,Blink:.42,'Press lips':.52},
  guilty:{Smile:.28,'Wide eyes':.84,'Brows up':.91,'Press lips':.36},
  relief:{Smile:.62,Blink:.65,'Jaw open':.36,Oo:.49},
  calm:{Smile:.22,'Brows up':.06},
  held:{'Brows up':.75,'Wide eyes':.35,'Jaw open':.16,Oo:.22},
  whoa:{'Brows up':1,'Wide eyes':.65,'Jaw open':.62,Oo:.2},
  ouch:{Blink:.85,Sneer:.5,Stretch:.55,'Brows down':.4,'Jaw open':.08},
  giggle:{Smile:.95,'Jaw open':.24,Blink:.42,'Brows up':.2},
  dizzy:{'Brows up':.35,'Brows down':.3,'Jaw open':.28,Blink:.35,Mouth:.4},
  over:{'Puff cheeks':.7,'Press lips':.4,'Brows up':.5,'Wide eyes':.3}
 };
 const face={},shown={},camera={centre:[0,middle,0],z:1,framing:1,shift:0,w:1,h:1};
 let dizzy=0,mood=null,moodUntil=0,nextBlink=1.6,blink=9,when=0,posed=-1,sway=[0,0,0],headV=[0,0,0];
 rig.speech={weights:new Float32Array(rig.names.length),mask:rig.names.map(()=>1),rotation:[0,0,0,1],zoom:0,look:0};
 rig.gaze=[0,0];

 // --- Sensors: what counts as down, and how hard the phone is being thrown about.
 const touch=navigator.maxTouchPoints>0;
 // iPads call themselves Macs, but no Mac has a touch screen.
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1;
 const sense={on:false,down:[0,-1,0],base:null,last:0};
 function motion(e){
  const a=e.accelerationIncludingGravity;
  if(!a||a.x===null||self.scene||!mine())return;
  // iPhones and iPads report the opposite sign to everything else.
  const sign=apple?1:-1;
  const turn=(screen.orientation?.angle??window.orientation??0)*Math.PI/180,c=Math.cos(turn),s=Math.sin(turn);
  const x=sign*(a.x*c-a.y*s)/9.81,y=sign*(a.x*s+a.y*c)/9.81,z=sign*a.z/9.81;
  if(!Number.isFinite(x+y+z))return;
  // Nobody holds a phone bolt upright. Treat the usual angle as level and let
  // it drift, but always take a sideways tilt at face value.
  const angle=Math.atan2(z,-y),size=Math.hypot(x,y,z);
  if(sense.base===null)sense.base=angle;
  const calm=Math.abs(size-1)<.15;
  if(calm&&Math.abs(x)<.85){
   const d=Math.atan2(Math.sin(angle-sense.base),Math.cos(angle-sense.base));
   if(Math.abs(d)<1.9)sense.base+=d*Math.min(1,(e.interval||16)/(e.interval>1?4000:4));
  }
  const cb=Math.cos(sense.base),sb=Math.sin(sense.base);
  const down=[x,y*cb-z*sb,y*sb+z*cb];
  sense.down=vec.mix(sense.down,down.map(v=>clamp(v,-4,4)),.45);
  dizzy=Math.min(1.6,dizzy+Math.max(0,Math.abs(size-1)-.45)*.035);
  if(!sense.on){sense.on=true;$('#tilt').hidden=true}
  wake();
 }
 const wants=()=>touch&&typeof DeviceMotionEvent!=='undefined'&&typeof DeviceMotionEvent.requestPermission==='function';
 // A desktop browser has no sensors, but its window can be shaken.
 const place0={x:window.screenX,y:window.screenY,vx:0,vy:0};
 function shaken(dt){
  const vx=(window.screenX-place0.x)/dt,vy=(window.screenY-place0.y)/dt;
  const push=[-(vx-place0.vx)/dt/9000,(vy-place0.vy)/dt/9000];
  place0.x=window.screenX;place0.y=window.screenY;place0.vx=vx;place0.vy=vy;
  return push.map(v=>clamp(v,-3,3));
 }

 // --- Touch -------------------------------------------------------------
 const TOUCH=[['crown','head',.19],['head','neck',.10],['neck','mid',.19],['mid','hips',.18],['shoulderL','elbowL',.08],['shoulderR','elbowR',.08],
  ['elbowL','handL',.08],['elbowR','handR',.08],['handL','tipL',.10],['handR','tipR',.10],['hipL','kneeL',.10],['hipR','kneeR',.10],['kneeL','footL',.09],['kneeR','footR',.09],['footL','footL',.17],['footR','footR',.17]];
 const turned=a=>{const s=Math.sin(yaw),c=Math.cos(yaw),d=Math.sin(pitch),f=Math.cos(pitch),x=c*a[0]+s*a[2],z=c*a[2]-s*a[0];return [x,f*a[1]-d*z,d*a[1]+f*z]};
 const unturned=a=>{const s=Math.sin(yaw),c=Math.cos(yaw),d=Math.sin(pitch),f=Math.cos(pitch),y=f*a[1]+d*a[2],z=f*a[2]-d*a[1];return [c*a[0]-s*z,y,c*z+s*a[0]]};
 function project(a){
  const v=turned(vec.sub(a,camera.centre));v[1]+=camera.shift;
  const depth=BODY_VIEW.distance-v[2],k=camera.z*camera.framing/depth*.5;
  return {x:camera.w/2+v[0]*k,y:camera.h/2-v[1]*k,depth,k};
 }
 function unproject(x,y,depth){
  const k=camera.z*camera.framing/depth*.5;
  return vec.add(unturned([(x-camera.w/2)/k,(camera.h/2-y)/k-camera.shift,BODY_VIEW.distance-depth]),camera.centre);
 }
 const local=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
 // Posing is easier with fewer places to hold.
 const HANDLES={tipL:'handL',tipR:'handR',head:'crown',neck:'crown',mid:'hips',hipL:'hips',hipR:'hips',shoulderL:'elbowL',shoulderR:'elbowR'};
 function grab(e){
  const [x,y]=local(e);let best=null;
  for(const [a,b,r] of TOUCH){
   const u=project(P[a].x),v=project(P[b].x),dx=v.x-u.x,dy=v.y-u.y,k=clamp(((x-u.x)*dx+(y-u.y)*dy)/(dx*dx+dy*dy||1),0,1);
   const wide=Math.max(r*(u.k+(v.k-u.k)*k),e.pointerType==='mouse'?9:22),d=Math.hypot(x-u.x-dx*k,y-u.y-dy*k)/wide;
   if(d<1&&(!best||d<best.d))best={d,name:k<.5?a:b,part:a};
  }
  if(!best)return false;
  if(self.scene)best.name=HANDLES[best.name]||best.name;
  else if(best.name.startsWith('tip'))best.name='hand'+best.name.slice(-1);
  const taken=[...puppet.held].find(([,h])=>h.point===P[best.name]);
  if(taken&&!taken[1].pinned)return false;
  if(taken)puppet.held.delete(taken[0]);
  const point=P[best.name],at=project(point.x);
  puppet.held.set(e.pointerId,{point,part:best.part,depth:at.depth,dx:at.x-x,dy:at.y-y,x,y,far:0,time:performance.now(),goal:point.x.slice()});
  mood=null;self.restUntil=when+4;wake();
  return true;
 }
 function drag(e){
  const h=puppet.held.get(e.pointerId);
  if(!h)return false;
  const [x,y]=local(e);
  h.far=Math.max(h.far,Math.hypot(x-h.x,y-h.y));
  h.goal=unproject(x+h.dx,y+h.dy,h.depth);
  h.goal[1]=Math.max(h.goal[1],.07);
  wake();
  return true;
 }
 function drop(e){
  const h=puppet.held.get(e.pointerId);
  if(!h)return false;
  puppet.held.delete(e.pointerId);self.restUntil=when+5;
  // In the game he stays as you leave him.
  if(self.scene){puppet.held.set('pin '+h.point.name,{point:h.point,goal:h.point.x.slice(),pinned:true});wake();return true}
  if(e.type==='pointerup'&&h.far<9&&performance.now()-h.time<260)poke(h);
  else if(e.type==='pointerup'&&!puppet.held.size)feel('giggle',.8);
  wake();
  return true;
 }
 function poke(h){
  const away=unturned([(h.dx<0?-1:1)*1.1,.5,-1.8]),name=h.point.name;
  puppet.kick(h.point,away.map(v=>v*(name==='crown'||name==='head'?2.1:1.7)));
  if(name==='crown'||name==='head')feel('ouch',.7);
  else if(name==='mid'||name==='hips'||name==='neck')feel('giggle',1.2);
  else feel('held',.5);
 }
 function feel(name,seconds){mood=name;moodUntil=when+seconds}

 // --- Every frame ---------------------------------------------------------
 const mine=()=>current.body===self||!!current.body&&current.body.inner===self;
 function wake(){if(!frame&&mine())run()}
 function step(ms){
  const dt=Math.min(ms,100)/1000;when+=dt;
  const g=sense.down.slice();
  if(self.scene)[g[0],g[1],g[2]]=self.scene.g||[0,-1,0];
  else if(!sense.on&&dt>.004){const [x,y]=shaken(dt);g[0]+=x;g[1]+=y}
  puppet.g=unturned(g);
  puppet.walls.x=self.scene?self.scene.halfWidth:Math.max(.42,camera.w*BODY_VIEW.distance/(camera.z||1)/Math.min(1,camera.framing)-.12);
  const before=P.head.x.slice();
  if(self.scene?.drive)self.scene.drive(dt);else puppet.step(dt);
  const v=vec.sub(P.head.x,before).map(d=>d/Math.max(dt,.004)),accel=vec.sub(v,headV);headV=v;
  dizzy=Math.max(0,dizzy-dt*.34);

  // Look at whatever is touching him, otherwise at the viewer.
  const hold=[...puppet.held.values()].find(h=>!h.pinned);
  let tx=0,ty=0;
  const face3=unturned([0,0,1]);
  let to=vec.add([0,0,0],face3,4);
  if(self.scene?.focus)to=vec.sub(self.scene.focus,P.head.x);
  else if(hold&&!hold.point.name.startsWith('crown')&&!hold.point.name.startsWith('head')){
   to=vec.add(vec.sub(hold.point.x,P.head.x),face3,.75);
  }else to[1]+=camera.centre[1]-P.head.x[1];
  tx=clamp(Math.atan2(to[0],to[2]),-1.05,1.05);
  if(Math.abs(Math.atan2(to[0],to[2]))>2)tx=0;
  ty=clamp(-Math.atan2(to[1],Math.hypot(to[0],to[2])),-.5,.75);
  tx+=.05*Math.sin(when*.43)+dizzy*.25*Math.sin(when*6.1);ty+=.02*Math.sin(when*.7)+dizzy*.18*Math.cos(when*6.1);
  const nx=vec.unit(vec.sub(P.head.x,P.neck.x)),lean=Math.atan2(nx[0],nx[1]),bow=Math.atan2(nx[2],Math.hypot(nx[0],nx[1]))-.2;
  const limp=1-puppet.support*.55,goal=[ty*.8+bow*limp*.8,tx*.75,-lean*(.35+.6*limp)];
  for(const [i,a,s] of [[0,'x','vx'],[1,'y','vy'],[2,'z','vz']]){
   look[s]+=((goal[i]-look[a])*95-look[s]*9)*dt;
   if(i===2)look[s]+=clamp(accel[0],-3,3)*.55;
   if(i===0)look[s]-=clamp(accel[2]+accel[1]*.4,-3,3)*.4;
   look[a]+=look[s]*dt;
  }
  // The long hair trails behind the head.
  const pull=vec.add(puppet.g.map(k=>k*.012),v,-.012);pull[1]+=.012;
  sway=vec.mix(sway,pull.map(k=>clamp(k,-.03,.03)),1-Math.exp(-dt*9));
  for(const q of ['L','R']){
   const fast=vec.gap(P['tip'+q].x,P['tip'+q].was)*120,held=hold&&hold.point.name.endsWith(q)&&/hand|tip/.test(hold.point.name);
   curl[q]+=((held||self.scene?.grip?.[q]?.9:clamp(.32-.10*fast,-.05,.32))-curl[q])*(1-Math.exp(-dt*8));
  }

  // Expression.
  if(mood&&when>moodUntil)mood=null;
  const falling=puppet.support<.35;
  const name=self.scene?.mood||mood||(falling||puppet.shock>.35?'whoa':dizzy>.42?'dizzy':puppet.g[1]>.35?'over':hold?'held':'calm'),want=FACES[name];
  if(when>nextBlink){blink=when;nextBlink=when+2+3.2*Math.random()}
  const shut=Math.max(0,1-Math.abs(when-blink-.07)/.08);
  let changed=false;
  for(const key of Object.keys(shapes)){
   let v0=want[key]||0;
   face[key]=(face[key]||0)+(v0-(face[key]||0))*(1-Math.exp(-dt*13));
   const v1=key==='Blink'?Math.max(face[key],name==='whoa'?0:shut):face[key];
   if(Math.abs(v1-(shown[key]??9))>.006){changed=true;shown[key]=v1}
  }
  const ex=clamp((tx-look.y)*.5+(dizzy>.42?.2*Math.sin(when*7):0),-.24,.24),ey=clamp((ty-look.x)*.5+(dizzy>.42?.14*Math.cos(when*7):0),-.15,.15);
  if(Math.abs(ex-rig.gaze[0])+Math.abs(ey-rig.gaze[1])>.012){rig.gaze=[ex,ey];changed=true}
  if(changed)expression();
 }
 function expression(){
  const W=rig.speech.weights;W.fill(0);
  for(const [label,[pos,neg]] of Object.entries(shapes)){
   const v=shown[label]||0;if(!v)continue;
   for(const [n,w] of Object.entries(v>=0?pos:neg)){const k=rig.names.indexOf(n);if(k>=0)W[k]=clamp(W[k]+w*Math.abs(v),0,1)}
  }
  pose(rig,0,true);posed=mode;
 }
 function paint(exportSize=0,pixelRatio=0){
  const w=exportSize||canvas.clientWidth,h=exportSize||canvas.clientHeight;
  if(!w||!h)return;
  const dpr=exportSize?1:pixelRatio||Math.min(devicePixelRatio,2.5,2600/Math.max(w,h))*(animating?quality:1);
  const W=Math.round(w*dpr),H=Math.round(h*dpr);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  if(posed!==mode)expression();
  const close=clamp((scale-1)/1.9,0,1),ease=close*close*(3-2*close);
  const cam=exportSize?{...camera}:camera;
  Object.assign(cam,{centre:[0,middle+(info.height-.33-middle)*ease,0],framing:scale,shift:offset*4,lens:null,w,h,
   z:Math.min(h*2*BODY_VIEW.distance/(info.height*1.12),w*BODY_VIEW.distance/.60)});
  self.scene?.frame(cam);
  const turn=self.scene?.head?.(look)||spinTo.times(spinTo.times(spinTo.about([0,1,0],look.y),spinTo.about([1,0,0],look.x)),spinTo.about([0,0,1],look.z));
  gl.useProgram(shader.p);fallback();
  upload(skeleton.update(puppet,turn,curl,self.scene?.headScale));
  const keeper=self.scene?.keeper,bellhop=self.scene?.bellhop,arcade=keeper||bellhop;
  const light=arcade?0:lighting,surfaceMode=arcade?0:mode;
  const all=[...headParts,...clothes],matrix=lightMatrix(lights[light].key),shadowed=surfaceMode<2&&!arcade;
  if(shadowed)shade.cast(shade.live,[...skins,...clothes],null,matrix,yaw,pitch,cam.centre);
  const loc=shader.loc;
  gl.useProgram(shader.p);
  gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(loc('head'),false,rig.head);gl.uniformMatrix4fv(loc('neck'),false,rig.neck);
  gl.uniform3fv(loc('eyeL'),rig.centres[0]);gl.uniform3fv(loc('eyeR'),rig.centres[1]);
  gl.uniform4fv(loc('lids'),rig.lids);gl.uniform2f(loc('lips'),rig.lipTop,rig.lipBottom);
  gl.uniform4f(loc('camera'),yaw,pitch,cam.framing,cam.shift);
  gl.uniform3fv(loc('origin'),cam.centre);gl.uniform3fv(loc('sway'),sway);
  gl.uniform1i(loc('bones'),3);gl.uniform1f(loc('shiftScale'),info.head.scale);
  gl.uniform1i(loc('floatingHead'),0);gl.uniform1i(loc('lighting'),light);gl.uniform1i(loc('keeper'),!!keeper);gl.uniform1i(loc('bellhop'),!!bellhop);
  gl.uniform3fv(loc('keyDirection'),lights[light].key);
  gl.uniform1i(loc('shadowed'),shadowed);gl.uniform1i(loc('traced'),0);gl.uniform1i(loc('clayOcclusion'),surfaceMode!==0);
  gl.uniform1i(loc('occluders'),1);gl.uniform1i(loc('aoMap'),2);
  gl.uniform2f(loc('viewport'),W,H);gl.uniform1f(loc('verticalShift'),cam.shift);
  gl.uniformMatrix3fv(loc('lightSpace'),false,matrix);
  gl.uniform2f(loc('frame'),cam.z/w,cam.z/h);gl.uniform2fv(loc('lens'),cam.lens||[0,0]);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shade.live.texture);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,gnm.ao);
  gl.activeTexture(gl.TEXTURE0);
  const show=(part,surface=part.surface,base=part.aoBase)=>{
   gl.uniform1i(loc('surface'),surface);gl.uniform1i(loc('aoBase'),base);
   gl.uniformMatrix4fv(loc('place'),false,part.surface<0?identity:place);
   gl.bindVertexArray(part.vao);
  };
  if(surfaceMode===2){
   gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);gl.uniform1i(loc('mode'),3);
   for(const part of all){show(part,part.surface<0?part.surface:0);gl.drawElements(gl.TRIANGLES,part.idx.count,part.idx.componentType,0)}
   gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  gl.uniform1i(loc('mode'),surfaceMode);
  if(surfaceMode===0){
   show(rig.hair);gl.bindTexture(gl.TEXTURE_2D,rig.hair.tex);
   gl.drawElements(gl.TRIANGLES,rig.hair.solid,gl.UNSIGNED_INT,0);
  }
  for(const part of all){
   if(keeper&&part.surface===-2)continue; // Glove geometry covers the wrists.
   if(part===clothes[0]){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,ao);gl.activeTexture(gl.TEXTURE0)}
   show(part);gl.uniform4fv(loc('mat'),part.values);gl.bindTexture(gl.TEXTURE_2D,part.tex);
   if(surfaceMode===2)drawEdges(part);
   else gl.drawElements(gl.TRIANGLES,part.idx.count,part.idx.componentType,0);
  }
  if(self.scene){self.scene.solid(cam);gl.useProgram(shader.p);fallback()}
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  if(shadowed&&pitch>-.12&&!self.scene?.air){show(floor,-6,-1);gl.uniform4f(loc('soles'),P.footL.x[0],P.footL.x[2],P.footR.x[0],P.footR.x[2]);
   gl.uniform2f(loc('lifted'),P.footL.x[1],P.footR.x[1]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  if(surfaceMode===0){
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,gnm.ao);gl.activeTexture(gl.TEXTURE0);
   show(rig.lashes,6,-1);gl.drawElements(gl.TRIANGLES,rig.lashes.count,gl.UNSIGNED_SHORT,0);
   if(rig.whiskers){show(rig.whiskers,11,-1);gl.drawElements(gl.TRIANGLES,rig.whiskers.count,gl.UNSIGNED_INT,0)}
   // Loose hairs are far below a pixel until the camera comes close.
   if(cam.z*cam.framing/BODY_VIEW.distance*dpr*.14>150){
    show(rig.flyaways,10);gl.drawElements(gl.TRIANGLES,rig.flyaways.count,gl.UNSIGNED_INT,0);
   }
  }
  gl.depthMask(true);gl.disable(gl.BLEND);
  gl.useProgram(program);
  const deg=((Math.round(yaw*180/Math.PI)%360)+360)%360;
  $('#deg').textContent=String(deg).padStart(3,'0')+'°';$('#dial').style.transform='rotate('+deg+'deg)';
  $('#shadow').style.opacity=0;
 }
 const self={
  step,paint,grab,drag,drop,project,puppet,scene:null,names:info.joints,rest:info.rest,
  get awake(){return !reduced.matches&&!document.hidden||puppet.held.size>0||puppet.speed()>.05&&when<self.restUntil},
  restUntil:0,
  enter(){
   rig.speech??=null;
   rig.speech={weights:new Float32Array(rig.names.length),mask:rig.names.map(()=>1),rotation:[0,0,0,1],zoom:0,look:0};
   rig.gaze=[0,0];posed=-1;for(const k of Object.keys(shown))delete shown[k];
   yaw=pitch=offset=0;scale=1;self.restUntil=when+4;
   window.addEventListener('devicemotion',motion);
   $('#tilt').hidden=!wants()||sense.on;
   paint();step(16);
  },
  leave(){
   window.removeEventListener('devicemotion',motion);sense.on=false;sense.down=[0,-1,0];sense.base=null;dizzy=0;
   puppet.held.clear();puppet.relax();mood=null;rig.speech=null;rig.extra.fill(0);yaw=pitch=offset=0;scale=1;
  },
  async tilt(){
   try{
    if(await DeviceMotionEvent.requestPermission()!=='granted')throw 0;
    $('#tilt').hidden=true;
   }catch{showNotice('Motion access is off. You can still grab him.')}
  }
 };
 return self;
}
if(typeof module!=='undefined')module.exports={createPuppet,createSkeleton,vec,spinTo};
