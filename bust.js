'use strict';

// Repairs for the fitted portrait, in bind space. The original GLB remains
// available separately. The viewer and the Photo GLB share these operations.
function repairBust(pos,weights,triangles,joints){
 const ramp=(x)=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
 const rim=new Map(),edges=new Map();
 for(let k=0;k<pos.length;k+=3){
  const x=pos[k],y=pos[k+1],z=pos[k+2];
  // Reconstruct the local radius at the nape from the fitted cross
  // sections on either side of the bumps. Feather into the jaw and ears.
  const radius=Math.hypot(x,z+.006);
  const mix=ramp((-.019-y)/.025)*ramp((y+.109)/.026)*ramp((.007-z)/.020)
    *ramp((.071-radius)/.009);
  if(mix>0){
   const rear=.0476+3.8*(y+.059)**2+6.1*Math.max(0,-y-.076)**2;
   const side=.0531+2.7*(y+.076)**2;
   const radial=rear+(side-rear)*(x/radius)**2;
   const factor=1+mix*(radial/radius-1);
   pos[k]=x*factor;
   pos[k+2]=(z+.006)*factor-.006;
  }
  // UV islands can duplicate positions along the shoulder seam.
  if(y<-.130){
   const key=x+','+y+','+z;
   if(!rim.has(key))rim.set(key,k/3);
  }
 }
 // Find the directed boundary in the lower part of the skin. Every internal
 // edge has a reverse partner. The lip opening is excluded by height.
 const id=i=>rim.get(pos[3*i]+','+pos[3*i+1]+','+pos[3*i+2]);
 for(let f=0;f<triangles.length;f+=3){
  for(let j=0;j<3;j++){
   const a=triangles[f+j],b=triangles[f+(j+1)%3];
   if(pos[a*3+1]>=-.130||pos[b*3+1]>=-.130)continue;
   const u=id(a),v=id(b);
   if(!edges.delete(v+':'+u))edges.set(u+':'+v,[u,v]);
  }
 }
 const next=new Map(edges.values()),ring=[];
 let i=next.keys().next().value;
 while(next.has(i)){
  ring.push(i);
  const j=next.get(i);next.delete(i);i=j;
 }
 if(!ring.length||i!==ring[0]||next.size)throw Error('Unexpected shoulder boundary');
 // The bottom edge has zero morph displacement. Bind it entirely to the
 // neck and feather the tiny residual head influence over the last 15 mm.
 for(let k=0;k<pos.length/3;k++){
  const y=pos[3*k+1],z=pos[3*k+2];
  // Smooth the head/neck transition where joint weights previously
  // changed abruptly. Preserve the face, ears and throat.
  const amount=ramp((-y-.021)/.026)*ramp((y+.123)/.032)*ramp((.004-z)/.024);
  if(amount>0){
   const head=k*4+(joints[k*4]===1?0:1),neck=k*4+(joints[k*4]===1?1:0);
   const target=1/(1+Math.exp(-(y+.067+.31*(z+.020))/.018));
   weights[head]+=amount*(target-weights[head]);weights[neck]=1-weights[head];
  }
  if(y>=-.120)continue;
  const offset=4*k,fade=ramp((-y-.120)/.015);
  weights[offset+1]*=1-fade;
  weights[offset]=1-weights[offset+1];
 }
 return makeBase(pos,ring);
}

// A rounded return from the curved shoulder cut into a flat underside.
// The outer row has exactly the same coordinates as the shoulder boundary.
function makeBase(pos,ring){
 const points=[],faces=[],n=ring.length;
 const levels=[1,.994,.976,.94,.88,.80,.70,.60,.51];
 const cy=-.199,cz=-.016;
 for(const [row,r] of levels.entries()){
  const t=Math.max(0,(r-.51)/.49);
  for(const k of ring){
   points.push(pos[3*k]*r,cy+(pos[3*k+1]-cy)*t**2.3,cz+(pos[3*k+2]-cz)*r);
  }
  if(row)for(let j=0;j<n;j++){
   const a=(row-1)*n+j,b=(row-1)*n+(j+1)%n;
   faces.push(b,a,a+n,b,a+n,b+n);
  }
 }
 const centre=points.length/3;
 points.push(0,cy,cz);
 for(let j=0;j<n;j++)faces.push(centre-n+(j+1)%n,centre-n+j,centre);
 const normals=new Float32Array(points.length);
 for(let k=0;k<faces.length;k+=3){
  const a=faces[k]*3,b=faces[k+1]*3,c=faces[k+2]*3;
  const ux=points[b]-points[a],uy=points[b+1]-points[a+1],uz=points[b+2]-points[a+2];
  const vx=points[c]-points[a],vy=points[c+1]-points[a+1],vz=points[c+2]-points[a+2];
  for(const k of [a,b,c]){
   normals[k]+=uy*vz-uz*vy;normals[k+1]+=uz*vx-ux*vz;normals[k+2]+=ux*vy-uy*vx;
  }
 }
 for(let k=0;k<normals.length;k+=3){
  const length=Math.hypot(normals[k],normals[k+1],normals[k+2]);
  for(let j=0;j<3;j++)normals[k+j]/=length;
 }
 return {positions:new Float32Array(points),normals,indices:new Uint16Array(faces)};
}
if(typeof module!=='undefined')module.exports={repairBust};
