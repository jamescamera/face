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
  const endY=-82-12*s+6*twist+3*cos(21*a);
  return [[10,116,-16],[9+37*c,143-6*s,-20-39*s],
   [71*c,121-15*s,-22-68*s],[84*c,78-11*s,-27-82*s],
   [83*c+5*twist,36,-32-79*s],[82*c-5*twist,3,-30-74*s+4*twist],
   [76*c-6*twist,-26,-23-70*s+6*twist],[75*c+4*twist,-49,-16-66*s],
   [78*c+4*twist,endY+12,-10-71*s-6*twist],[c*(84+10*flick)+3*twist,endY+14*flick,-5-88*s]];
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
 const vertices=[],indices=[];
 // Flattened tapered sections carry their own tangent for directional sheen.
 function lock(path,width,shade,fine){
  const steps=(path.length-1)*(fine?2:4),sides=fine?3:8;
  const stride=fine?sides:sides+1;
  const length=(width<2 ? .82+.18*random() : .91+.09*random()),phase=6.28*random();
  const centres=[];
  for(let i=0;i<=steps;i++){
   const t=i/steps,p=curve(path,t*length);
   const wave=(fine?2.3:2.1)*sin(phase+t*13)*sin(PI*t);
   centres.push([p[0]+wave,p[1],p[2]+wave*.65]);
  }
  let axis;
  for(let i=0;i<=steps;i++){
   const p=centres[i],t=i/steps,before=centres[Math.max(0,i-1)],after=centres[Math.min(steps,i+1)];
   const tangent=unit(after.map((v,k)=>v-before[k]));
   if(!axis)axis=unit(cross(tangent,[p[0],p[1]-45,p[2]-10]));
   const up=unit(cross(axis,tangent));
   axis=unit(cross(tangent,up));
   const r=width*(.002+Math.min(1,.28+4*t)*Math.pow(1-t*t,.71));
   const idx=vertices.length/11;
   for(let j=0;j<stride;j++){
    const a=2*PI*j/sides,x=cos(a),y=sin(a),flat=fine ? .88 : .57;
    for(let k=0;k<3;k++)vertices.push(.001*(p[k]+r*(x*axis[k]+flat*y*up[k])));
    for(let k=0;k<3;k++)vertices.push(x*flat*axis[k]+y*up[k]);
    vertices.push((fine?0:j/sides),shade*(.50+.50*Math.min(1,t*3)),...tangent);
    if(i&&j<sides){
     const u=idx+j,v=idx+(j+1)%stride;
     indices.push(u-stride,u,v-stride,u,v,v-stride);
    }
   }
  }
 }
 function bunch(path,width){
  const variation=.6+width*.30;
  const guide=path.map((p,i)=>p.map(v=>v+jitter()*variation*(i===path.length-1?2:1)));
  lock(guide,width,.68+.58*random(),false);
  for(let k=0;k<4;k++){
   const delta=[jitter(),jitter(),jitter()];
   const strand=guide.map((p,i)=>p.map((v,j)=>v+width*delta[j]*(i===0 ? .12 : .87)+jitter()*(width*.32)));
   lock(strand,.12+random()*.32,.75+random()*1.4,true);
  }
 }
 function sweep(guides,count,width){
  for(let i=0;i<count;i++){
   const f=(i+.8*random())/count*(guides.length-1),k=Math.floor(f);
   bunch(guides[k].map((p,j)=>mix(p,guides[k+1][j],f-k)),width*(.57+.64*random()));
  }
 }
 for(let i=0;i<90;i++)bunch(back(PI*(i+random())/90),5+5*random());
 // Fill the underside at the nape, shortening the inner layer towards the neck.
 for(let i=0;i<36;i++){
  const path=back(PI*(i+random())/36);
  bunch(path.map(([x,y,z],j)=>[x*.88,y-6,z+Math.min(23,j*3)]),8);
 }
 sweep(fringe,65,6.6);
 sweep(part,48,6.5);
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
 // Follow the curved crown from the part into the back layers. Start
 // beneath the existing locks so their cut ends stay inside the hairstyle.
 sweep([
  [[-27,127,-13],[-14,141,-14],[2,145,-21],[18,140,-33],[30,127,-49],[38,108,-72],[41,86,-90]],
  [[-27,119,-39],[-17,135,-40],[0,139,-46],[11,132,-59],[16,117,-73],[17,102,-88],[20,79,-99]],
  [[-48,114,-28],[-36,132,-34],[-20,139,-42],[-13,132,-60],[-14,118,-76],[-25,94,-87],[-32,71,-92]]
 ],22,4.4);
 sweep([
  [[-12,131,-34],[0,143,-30],[13,146,-23],[24,144,-13],[40,136,-5],[59,119,-3]],
  [[-14,136,-8],[2,146,-7],[17,148,2],[28,145,14],[44,138,23],[58,116,21]],
  [[-15,132,12],[-1,145,17],[14,145,24],[24,143,36],[37,136,44],[53,116,45]],
  [[-7,130,33],[0,140,42],[13,142,49],[23,138,56],[38,129,62],[51,106,61]]
 ],29,3.7);
 return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}

// Millimetres in the fitted bind pose. Move only external skin, leaving
// the lip seam, oral cavity, eyelids, teeth and animation deltas intact.
function portraitShape(base,skin){
 const result=base.slice();
 const ramp=(lo,hi,v)=>{const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t)};
 for(const i of new Set(skin)){
  const k=3*i,x=base[k]*1000,y=base[k+1]*1000,z=base[k+2]*1000,a=Math.abs(x);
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
