'use strict';
const fixBust=typeof module!=='undefined'?require('./bust.js').repairBust:repairBust;

// Guides in millimetres, relative to this portrait's GNM bind pose.
// Each row follows one lock from inside the scalp out to its free end.
function portraitHair(){
 const fringe=[
  [[26,111,78],[23,126,86],[4,129,97],[-24,116,100],[-49,92,91],[-63,65,68],[-67,27,64]],
  [[26,117,69],[17,136,79],[-8,138,88],[-41,119,86],[-64,95,71],[-71,58,50],[-69,5,58]],
  [[23,122,52],[11,144,61],[-21,146,69],[-55,123,71],[-75,89,52],[-78,40,44],[-69,3,56]],
  [[19,128,30],[2,151,35],[-38,144,46],[-69,116,48],[-81,81,35],[-80,25,34],[-64,-14,50]],
  [[14,129,5],[-10,153,16],[-50,140,26],[-79,105,24],[-86,75,13],[-79,49,-6],[-85,25,-25]],
  [[10,119,-33],[-16,145,-22],[-54,131,-13],[-79,105,-14],[-87,73,-25],[-83,43,-39],[-85,12,-46]]
 ];
 const part=[
  [[20,113,80],[36,123,86],[52,108,81],[63,88,72],[69,69,55],[69,44,41],[67,25,32]],
  [[20,117,63],[43,132,67],[62,112,65],[70,92,58],[76,68,46],[72,45,33],[67,22,32]],
  [[16,127,33],[41,142,42],[68,120,41],[81,94,32],[83,73,25],[80,48,13],[79,36,-13]],
  [[11,127,9],[39,147,19],[70,122,20],[85,94,8],[84,71,-4],[81,52,-19],[83,28,-32]],
  [[6,120,-32],[37,140,-23],[65,121,-18],[82,94,-22],[86,69,-30],[79,39,-39],[83,15,-42]]
 ];
 // Wrap the nape in a half ellipse. The shorter outer locks flick past the ears.
 function back(a){
  const c=Math.cos(a),s=Math.sin(a),side=Math.abs(c);
  const twist=sin(9*a),flick=Math.pow(side,4);
  const endY=-79-11*s+5*twist+4*cos(21*a);
  return [[6,132,-25],[6+37*c,144-7*s,-22-39*s],
   [71*c,121-15*s,-22-68*s],[84*c,78-11*s,-27-82*s],
   [83*c+5*twist,36,-32-79*s],[82*c-5*twist,3,-30-74*s+4*twist],
   [76*c-6*twist,-26,-23-70*s+6*twist],[75*c+4*twist,-49,-16-66*s],
   [76*c+3*twist,endY+10,-12-66*s-5*twist],[c*(83+10*flick)+5*twist,endY+12*flick,-8-80*s]];
 }
 let seed=414;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const jitter=()=>random()*2-1;
 const {sin,cos,PI}=Math;
 const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
 const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
 const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
 function curve(points,t){
  const last=points.length-1,u=t*last,i=Math.min(last-1,Math.floor(u)),f=u-i;
  const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(last,i+2)];
  return b.map((q,k)=>{
   const m=(c[k]-a[k])*.5,n=(d[k]-q)*.5;
   return q+f*(m+f*(3*(c[k]-q)-2*m-n+f*(2*(q-c[k])+m+n)));
  });
 }
 // Locks come first in the index buffer, so the viewer can draw them alone and
 // render the fine strands as ribbons. The GLB keeps both as tubes.
 const vertices=[],indices=[],fineIndices=[],strands=[];
 // Turn the roots around an off-centre whorl, fading the twist out
 // before it reaches the forehead or the ears. Work in millimetres.
 function groom([x,y,z]){
  const dx=x-6,dz=z+28;
  const crown=Math.max(0,Math.min(1,(y-93)/36));
  const angle=1.04*Math.exp(-(dx*dx+dz*dz)/1500)*crown;
  const c=cos(angle),s=sin(angle);
  const bend=3.2*sin(z*.058+.6)*Math.exp(-dx*dx/880)*crown;
  return [6+dx*c-dz*s+bend,y,-28+dx*s+dz*c];
 }
 // Flattened tapered sections carry their own tangent for directional sheen.
 function lock(path,width,shade,fine){
  const steps=(path.length-1)*(fine?2:4),sides=fine?3:6;
  const stride=fine?sides:sides+1;
  const length=(width<2 ? .81+.19*random() : .86+.14*random()),phase=6.28*random();
  const at=t=>{
   const p=curve(path,t*length);
   const wave=(fine?1.4:2.5)*sin(phase+t*11)*sin(PI*t);
   return groom([p[0]+wave,p[1],p[2]+wave*.65]);
  };
  const centres=Array.from({length:steps+1},(_,i)=>at(i/steps));
  if(fine){
   const n=(path.length-1)*4;
   const points=Array.from({length:n+1},(_,i)=>at(i/n)).flat();
   strands.push({points:Float32Array.from(points,v=>v*.001),radius:width*.001,shade});
  }
  let axis;
  for(let i=0;i<=steps;i++){
   const p=centres[i],t=i/steps,before=centres[Math.max(0,i-1)],after=centres[Math.min(steps,i+1)];
   const tangent=unit(after.map((v,k)=>v-before[k]));
   if(!axis)axis=unit(cross(tangent,[p[0],p[1]-45,p[2]-10]));
   const up=unit(cross(axis,tangent));
   axis=unit(cross(tangent,up));
   const taper=fine?1-t*t:Math.pow(1-t*t*t,1.72);
   const r=width*(.003+Math.min(1,.26+4*t)*taper);
   const idx=vertices.length/11;
   for(let j=0;j<stride;j++){
    const a=2*PI*j/sides,x=cos(a),y=sin(a),flat=fine ? .88 : .57;
    for(let k=0;k<3;k++)vertices.push(.001*(p[k]+r*(x*axis[k]+flat*y*up[k])));
    for(let k=0;k<3;k++)vertices.push(x*flat*axis[k]+y*up[k]);
    // A full turn samples one repeat of the strand texture. A small
    // shift along the length keeps the fibres from running in parallel.
    const u=1+phase+j/sides+.016*sin(t*10+phase);
    vertices.push(fine?-1:u,shade*(.38+.62*Math.min(1,t*3.7)),...tangent);
    if(i&&j<sides){
     const u=idx+j,v=idx+(j+1)%stride;
     (fine?fineIndices:indices).push(u-stride,u,v-stride,u,v,v-stride);
    }
   }
  }
 }
 function bunch(path,width){
  const variation=.54+width*.24;
  const guide=path.map((p,i)=>p.map(v=>v+jitter()*variation*(i===path.length-1?2.35:1)));
  lock(guide,width,.76+.46*random(),false);
  for(let k=0;k<3;k++){
   const delta=[jitter(),jitter(),jitter()];
   // Let a few individual hairs lift off the top of each lock, then
   // settle into it again before the tip.
   const strand=guide.map((p,i)=>{
    const t=i/(guide.length-1);
    const lift=k===0?sin(PI*t)*Math.min(4.8,width*.88):0;
    const out=unit([p[0],Math.max(0,p[1]-45),p[2]]);
    return p.map((v,j)=>v+out[j]*lift+width*delta[j]*(i===0 ? .12 : .82)+jitter()*(width*.10));
   });
   lock(strand,.09+random()*.16,.89+random()*.96,true);
  }
 }
 function sweep(guides,count,width){
  for(let i=0;i<count;i++){
   const f=(i+.8*random())/count*(guides.length-1),k=Math.floor(f);
   bunch(guides[k].map((p,j)=>mix(p,guides[k+1][j],f-k)),width*(.57+.64*random()));
  }
 }
 for(let i=0;i<118;i++)bunch(back(PI*(i+random())/118),4+4*random());
 // Fill the underside at the nape, shortening the inner layer towards the neck.
 for(let i=0;i<28;i++){
  const path=back(PI*(i+random())/28);
  bunch(path.map(([x,y,z],j)=>[x*.88,y-6,z+Math.min(23,j*3)]),8);
 }
 sweep(fringe,87,5.1);
 sweep(part,68,5.0);
 // A few separated forelocks break the silhouette below the main sweep.
 sweep([
  [[25,113,78],[21,127,91],[4,124,103],[-21,109,108],[-34,88,110],[-37,62,107]],
  [[20,117,73],[14,132,90],[-5,125,103],[-33,104,101],[-48,84,92],[-57,46,87]]
 ],10,1.25);
 sweep([
  [[-49,98,53],[-73,81,54],[-77,49,51],[-76,16,40],[-68,-4,40],[-64,-20,53]],
  [[-50,92,44],[-78,79,40],[-79,48,35],[-78,11,28],[-74,-14,27],[-66,-39,39]]
 ],12,3);
 sweep([
  [[52,100,51],[70,83,50],[75,59,46],[72,38,33],[68,16,31]],
  [[57,89,39],[76,77,43],[77,55,34],[76,41,26],[71,19,21]]
 ],9,3.8);
 // Wisps at the part and over the longer temple. Vary their lengths independently.
 sweep([
  [[22,107,81],[20,116,93],[9,121,96],[-10,117,98],[-26,106,99]],
  [[24,109,80],[28,119,88],[34,119,89],[42,108,89],[51,91,83]]
 ],7,.95);
 sweep([
  [[-70,59,39],[-74,32,49],[-71,0,45],[-64,-19,52],[-59,-31,58]],
  [[-65,52,34],[-76,24,38],[-75,-6,32],[-64,-33,34],[-63,-53,48]]
 ],7,1.5);
 // Transition from the skin into the part with a thin layer of short roots.
 // Keep the long guides above intact so the silhouette remains recognisable.
 function wisps(a,b,count,spread,radius){
  for(let i=0;i<count;i++){
   const f=(i+random())/count,phase=random()*PI*2,fluff=jitter()*spread;
   const path=a.map((p,k)=>{
    const v=mix(p,b[k],f),t=k/(a.length-1);
    v[0]+=spread*.65*sin(phase+t*3)+jitter()*.55;
    v[1]+=fluff*(.3+t)+jitter()*.65;
    v[2]+=spread*.6*sin(phase+t*2)+jitter()*.45;
    return v;
   });
   lock(path,radius*(.48+random()),.84+random()*1.55,true);
  }
 }
 wisps([
  [21,108,89],[15,116,101],[3,118,105],[-10,109,106],[-21,101,108],[-34,87,106],[-44,72,100]
 ],[
  [22,108,91],[16,120,97],[-1,129,100],[-23,120,102],[-42,102,100],[-54,83,87],[-61,62,79]
 ],66,3,.31);
 wisps([
  [20,109,84],[25,116,95],[34,112,96],[43,102,95],[51,94,87],[57,82,82],[63,72,73]
 ],[
  [22,112,84],[29,119,94],[43,118,89],[53,104,86],[60,87,76],[66,70,67],[69,54,59]
 ],50,2.7,.26);
 sweep([
  [[32,112,84],[42,113,95],[51,103,90],[59,88,81],[64,71,74],[68,56,65],[70,43,54]],
  [[35,111,76],[48,116,88],[57,100,86],[64,85,77],[68,64,70],[71,47,58],[71,34,46]]
 ],9,2.4);
 // Shorter baby hairs at the temples and a handful of longer curling flyaways.
 wisps([[48,99,76],[54,95,84],[61,81,78],[65,69,72],[68,55,61],[68,48,53]],
       [[53,97,71],[60,84,77],[66,66,67],[68,57,63],[70,43,51],[70,31,46]],25,1.5,.24);
 wisps([[-8,117,95],[-20,115,108],[-30,104,111],[-40,92,106],[-46,79,104],[-50,67,103]],
       [[-16,119,91],[-31,117,103],[-45,104,99],[-55,87,92],[-61,73,81],[-61,57,81]],12,4,.18);
 wisps([[-32,96,96],[-39,94,101],[-48,83,97],[-53,67,95],[-52,47,96],[-48,35,94]],
       [[-47,90,78],[-56,85,88],[-60,75,84],[-66,57,78],[-65,36,78],[-59,23,81]],30,3,.26);
 wisps([[23,113,83],[30,127,89],[54,113,88],[71,91,68],[82,56,46],[83,28,31],[76,11,38]],
       [[27,113,70],[37,128,83],[58,112,83],[74,84,62],[82,48,40],[85,30,36],[82,20,42]],7,4,.14);
 wisps([[8,116,93],[-7,129,97],[-33,119,100],[-56,100,91],[-73,77,73],[-84,64,64]],
       [[12,122,89],[-11,140,91],[-34,130,94],[-55,114,90],[-75,84,76],[-81,61,60]],12,4,.18);
 // Overlap the shorter hairs at the temple with the deeper side part.
 sweep([
  [[46,96,70],[55,95,84],[63,81,78],[67,67,71],[69,51,62],[71,36,52],[69,27,44]],
  [[49,96,62],[58,97,76],[65,80,68],[71,66,61],[73,49,52],[72,33,42],[70,21,36]]
 ],13,2.8);
 // Build a low, continuous layer under the part. The higher strands
 // lift from alternating sides of this line and flow into longer locks.
 sweep([
  [[10,123,-26],[8,138,-21],[6,143,-6],[8,145,16],[12,142,37],[17,137,55],[22,121,78]],
  [[6,122,-28],[4,137,-23],[1,141,-4],[2,144,14],[6,142,38],[12,134,56],[18,119,77]]
 ],9,4);
 const left=[
  [[8,133,-29],[3,144,-31],[-15,144,-34],[-34,138,-39],[-51,126,-49],[-68,103,-56],[-74,80,-56]],
  [[12,136,-3],[3,149,0],[-20,153,5],[-49,142,6],[-68,122,4],[-83,95,-1],[-86,68,-15]],
  [[16,133,35],[6,148,39],[-20,152,46],[-46,140,50],[-68,116,48],[-79,89,39],[-82,62,36]],
  [[23,119,68],[14,136,72],[-6,140,84],[-34,129,87],[-58,108,80],[-69,83,68],[-75,56,52]]
 ];
 const right=[
  [[5,132,-28],[14,142,-29],[32,143,-32],[52,132,-39],[68,112,-46],[76,91,-49],[77,65,-52]],
  [[9,135,-3],[19,147,-1],[41,146,4],[63,134,4],[78,113,-1],[85,85,-9],[83,57,-21]],
  [[16,133,35],[27,143,40],[48,141,44],[65,125,43],[78,103,39],[83,81,32],[79,53,23]],
  [[22,117,70],[34,130,76],[47,126,80],[60,113,77],[70,90,65],[75,71,52],[73,48,43]]
 ];
 sweep(left,34,3.4);
 sweep(right,31,3.4);
 // Bridge the temple from behind the fringe to the top of the ear.
 sweep([
  [[47,91,58],[61,92,72],[68,78,66],[72,57,58],[72,38,48],[68,21,41],[68,6,36]],
  [[53,92,40],[66,91,60],[73,75,56],[77,58,48],[77,41,41],[76,21,31],[72,9,28]]
 ],12,3.4);
 // Feather the front edge where the part fans out over the forehead.
 sweep([
  [[21,109,80],[19,121,91],[10,129,95],[-9,129,97],[-30,119,97],[-45,105,89]],
  [[25,110,79],[25,123,86],[17,131,88],[-4,134,93],[-26,124,92],[-46,108,85]]
 ],6,2.1);
 wisps([[19,111,89],[13,121,98],[1,125,101],[-17,121,101],[-35,112,94],[-50,97,89]],
       [[26,111,86],[22,119,92],[15,129,93],[-2,133,96],[-25,124,99],[-45,103,92]],38,2.5,.25);
 wisps([[19,110,88],[25,121,94],[35,118,95],[45,107,91],[57,87,82]],
       [[28,110,82],[34,119,90],[43,118,86],[55,111,80],[65,90,69]],26,2.1,.2);
 // Looser, overlapping strands at the crown soften the line of the part.
 for(const group of [left,right]){
  for(let k=0;k<group.length-1;k++){
   const raised=path=>path.map(([x,y,z],i)=>[x,y+[0,1,1.6,2,1,0,0][i],z]);
   wisps(raised(group[k]),raised(group[k+1]),16,3,.2);
  }
 }
 // Close the wedge between the side sweep and the back, then cover the scalp
 // above the shorter side's ear.
 sweep([
  [[10,126,-10],[-20,147,-8],[-55,132,-8],[-78,106,-8],[-85,75,-15],[-82,46,-28],[-82,15,-41]],
  [[8,130,-26],[-24,144,-22],[-61,125,-20],[-81,95,-22],[-85,62,-30],[-82,30,-38],[-79,2,-44]]
 ],17,4.2);
 sweep([
  [[58,122,2],[75,101,0],[81,79,-5],[80,60,-10],[78,45,-15],[76,33,-24],[75,20,-33]],
  [[56,119,-25],[74,98,-27],[81,76,-31],[80,54,-35],[78,34,-39],[76,16,-42],[75,2,-44]]
 ],17,4.1);
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices.concat(fineIndices)),solid:indices.length,strands};
}

// Millimetres in the fitted bind pose. Move only external skin, leaving
// the lip seam, oral cavity, eyelids, teeth and animation deltas intact.
function portraitShape(base,skin){
 const result=base.slice();
 const ramp=(lo,hi,v)=>{const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t)};
 for(const i of new Set(skin)){
  const k=3*i,x=base[k]*1000,y=base[k+1]*1000,z=base[k+2]*1000,a=Math.abs(x);
  // Raise the knitted collar off the skin and ease it back into the shoulders.
  if(y<-62){
   const radius=Math.hypot(x,z+4),c=(z+4)/radius,depth=-86.75-23.5*c-6.75*(2*c*c-1)-y;
   const rise=.0019*ramp(-.6,1.6,depth)*ramp(20,5,depth)*ramp(-138,-128,y);
   result[k]+=rise*x/radius;result[k+2]+=rise*c;
  }
  if(z<60||y>0)continue;
  const front=ramp(60,100,z);
  const chin=front*ramp(-47,-83,y)*ramp(-107,-88,y);
  result[k]+=.0025*chin*Math.tanh(x/17);
  // Taper the central volume down towards the outer ends of the moustache.
  const arch=y+28+13*(a/42)**2;
  const hair=front*ramp(43,32,a)*ramp(12,3,Math.abs(arch))*ramp(-39,-33,y+9*ramp(22,37,a));
  result[k+2]+=.0038*hair+.0014*chin;
 }
 return result;
}

// Update only the skin normals in the exported bind pose.
function portraitNormals(pos,triangles,original){
 const n=new Float32Array(pos.length);
 for(let i=0;i<triangles.length;i+=3){
  const a=3*triangles[i],b=3*triangles[i+1],c=3*triangles[i+2];
  const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2];
  const vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2];
  for(const p of [a,b,c]){
   n[p]+=uy*vz-uz*vy;n[p+1]+=uz*vx-ux*vz;n[p+2]+=ux*vy-uy*vx;
  }
 }
 const result=original.slice();
 for(let k=0;k<n.length;k+=3){
  const length=Math.hypot(n[k],n[k+1],n[k+2]);
  if(length&&((pos[k+1]<0&&pos[k+2]>.06)||(pos[k+1]<-.015&&pos[k+1]>-.116&&pos[k+2]<.01)))for(let j=0;j<3;j++)result[k+j]=n[k+j]/length;
 }
 return result;
}

// Append the hair in a second mesh, leaving the source rig untouched.
// Return blob parts so the browser and command-line exporter share one format.
function hairGLB(input,{vertices,indices},detail){
 const jsonEnd=20+new DataView(input.buffer,input.byteOffset).getUint32(12,true);
 const doc=JSON.parse(new TextDecoder().decode(input.subarray(20,jsonEnd)));
 const bin=input.subarray(jsonEnd+8);
 const view=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 const head=doc.nodes.findIndex(n=>n.name==='head');
 const skin=doc.skins[0],joint=skin.joints.indexOf(head);
 if(head<0||joint<0)throw Error('GNM head joint missing');
 const ibm=doc.accessors[skin.inverseBindMatrices];
 const offset=(doc.bufferViews[ibm.bufferView].byteOffset||0)+(ibm.byteOffset||0)+joint*64;
 const inverse=Array.from({length:16},(_,i)=>view.getFloat32(offset+i*4,true));

 // The original binary payload stays at offset zero, preserving all morphs,
 // skin weights, textures and animation curves exactly.
 const blocks=[bin];
 let size=bin.length;
 function append(data,target,type,componentType,count,extra={}){
  const bufferView=doc.bufferViews.length;
  doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.byteLength,target});
  blocks.push(data);
  size+=data.byteLength;
  return doc.accessors.push({bufferView,type,componentType,count,...extra})-1;
 }
 // Use the same fitted geometry and colour map as the Photo renderer.
 const face=doc.meshes[0].primitives.find(p=>doc.materials[p.material].name==='Skin');
 if(face){
  const attr=face.attributes;
  const data=(id,Type,components)=>{
   const acc=doc.accessors[id],bv=doc.bufferViews[acc.bufferView];
   return new Type(bin.buffer,bin.byteOffset+(bv.byteOffset||0)+(acc.byteOffset||0),components*acc.count);
  };
  const skin=data(face.indices,Uint32Array,1);
  const fitted=portraitShape(data(attr.POSITION,Float32Array,3),skin);
  const weights=data(attr.WEIGHTS_0,Float32Array,4).slice();
  const cap=fixBust(fitted,weights,skin,data(attr.JOINTS_0,Uint8Array,4));
  const normals=portraitNormals(fitted,skin,data(attr.NORMAL,Float32Array,3));
  for(const [id,values] of [[attr.POSITION,fitted],[attr.NORMAL,normals],[attr.WEIGHTS_0,weights]]){
   const bv=doc.bufferViews[doc.accessors[id].bufferView];
   bv.byteOffset=size;
   blocks.push(values);size+=values.byteLength;
  }
  // Place the underside in the neck's bind frame, like the hair on the head.
  const neck=doc.nodes.findIndex(n=>n.name==='neck');
  const neckOffset=(doc.bufferViews[ibm.bufferView].byteOffset||0)+(ibm.byteOffset||0)+doc.skins[0].joints.indexOf(neck)*64;
  const matrix=Array.from({length:16},(_,i)=>view.getFloat32(neckOffset+i*4,true));
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  cap.positions.forEach((v,k)=>{min[k%3]=Math.min(min[k%3],v);max[k%3]=Math.max(max[k%3],v)});
  const count=cap.positions.length/3;
  const attributes={POSITION:append(cap.positions,34962,'VEC3',5126,count,{min,max}),
   NORMAL:append(cap.normals,34962,'VEC3',5126,count)};
  const material=doc.materials.push({name:'Bust underside',doubleSided:true,
   pbrMetallicRoughness:{baseColorFactor:[.006,.005,.008,1],metallicFactor:0,roughnessFactor:.86}})-1;
  const mesh=doc.meshes.push({name:'Bust base',primitives:[{attributes,material,
   indices:append(new Uint32Array(cap.indices),34963,'SCALAR',5125,cap.indices.length)}]})-1;
  doc.nodes[neck].children.push(doc.nodes.push({name:'Bust base',mesh,matrix})-1);
  if(detail){
   const image=doc.images[doc.textures[doc.materials[face.material].pbrMetallicRoughness.baseColorTexture.index].source];
   const bv=doc.bufferViews[image.bufferView];
   bv.byteOffset=size;bv.byteLength=detail.byteLength;image.mimeType='image/jpeg';
   const pad=(4-detail.byteLength%4)%4;
   blocks.push(detail,new Uint8Array(pad));size+=detail.byteLength+pad;
  }
 }
 const count=vertices.length/11;
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
 const colours=new Uint8Array(count*4);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<count;i++){
  const j=i*11,len=Math.hypot(vertices[j+3],vertices[j+4],vertices[j+5]);
  for(let k=0;k<3;k++){
   const p=vertices[j+k];
   positions[i*3+k]=p;
   min[k]=Math.min(min[k],p);max[k]=Math.max(max[k],p);
   normals[i*3+k]=vertices[j+3+k]/len;
   colours[i*4+k]=Math.round([92,57,38][k]*vertices[j+7]);
  }
  colours[i*4+3]=255;
 }
 const attributes={
  POSITION:append(positions,34962,'VEC3',5126,count,{min,max}),
  NORMAL:append(normals,34962,'VEC3',5126,count),
  COLOR_0:append(colours,34962,'VEC4',5121,count,{normalized:true})
 };
 const material=doc.materials.push({name:'Chestnut hair',doubleSided:true,
  pbrMetallicRoughness:{baseColorFactor:[.13,.13,.13,1],metallicFactor:0,roughnessFactor:.72}})-1;
 const mesh=doc.meshes.push({name:'Swept hair',primitives:[{
  attributes,material,indices:append(indices,34963,'SCALAR',5125,indices.length)
 }]})-1;
 // The child inherits the head's world transform, so convert from bind space once.
 const hairNode=doc.nodes.push({name:'Hair',mesh,matrix:inverse})-1;
 (doc.nodes[head].children??=[]).push(hairNode);
 doc.buffers[0].byteLength=size;
 const json=new TextEncoder().encode(JSON.stringify(doc));
 const text=new Uint8Array((json.length+3)&~3).fill(32);
 text.set(json);
 const header=new Uint32Array([0x46546c67,2,28+text.length+size,text.length,0x4e4f534a]);
 const chunk=new Uint32Array([size,0x004e4942]);
 return [header,text,chunk,...blocks];
}

if(typeof module!=='undefined')module.exports={portraitHair,hairGLB};
