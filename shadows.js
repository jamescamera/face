'use strict';
// Orthographic shadow rays. In light coordinates every ray points down -Z,
// so ray/triangle intersection reduces to two barycentric tests and depth.
// A tiled index limits each ray to triangles that overlap its light-space tile.
function trace({meshes,light,yaw,pitch,size},progress){
 const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
 const z=unit(light),x=unit([z[2],0,-z[0]]);
 const y=[z[1]*x[2],z[2]*x[0]-z[0]*x[2],-z[1]*x[0]];
 const matrix=new Float32Array([x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]]);
 const tile=4,rows=size/tile,counts=new Uint32Array(rows*rows+1);
 const total=meshes.reduce((n,m)=>n+m.indices.length/3,0);
 const triangles=new Float32Array(total*9),bounds=new Uint16Array(total*4);
 const s=Math.sin(yaw),c=Math.cos(yaw),d=Math.sin(pitch),f=Math.cos(pitch);
 let count=0;
 for(const {positions:p,indices,transform:m} of meshes){
  // Transfer copies let us reuse the input storage for projected vertices.
  for(let i=0;i<p.length;i+=3){
   let a=p[i],b=p[i+1],h=p[i+2];
   if(m){
    const u=a,v=b;
    a=m[0]*u+m[4]*v+m[8]*h+m[12];
    b=m[1]*u+m[5]*v+m[9]*h+m[13];
    h=m[2]*u+m[6]*v+m[10]*h+m[14];
   }
   b-=.023;
   const X=c*a+s*h,t=c*h-s*a,Y=f*b-d*t,Z=d*b+f*t;
   p[i]=size*(.5+(x[0]*X+x[1]*Y+x[2]*Z)/.54);
   p[i+1]=size*(.5+(y[0]*X+y[1]*Y+y[2]*Z)/.54);
   p[i+2]=z[0]*X+z[1]*Y+z[2]*Z;
  }
  for(let j=0;j<indices.length;j+=3){
   const a=3*indices[j],b=3*indices[j+1],h=3*indices[j+2];
   const u=p[a],v=p[a+1],ux=p[b]-u,uy=p[b+1]-v,vx=p[h]-u,vy=p[h+1]-v;
   const det=ux*vy-uy*vx;
   if(Math.abs(det)<1e-7)continue;
   const l=Math.max(0,Math.ceil(Math.min(u,p[b],p[h])-.5));
   const r=Math.min(size-1,Math.floor(Math.max(u,p[b],p[h])-.5));
   const lo=Math.max(0,Math.ceil(Math.min(v,p[b+1],p[h+1])-.5));
   const hi=Math.min(size-1,Math.floor(Math.max(v,p[b+1],p[h+1])-.5));
   if(l>r||lo>hi)continue;
   const k=count*9,i=count*4;
   triangles[k]=u;triangles[k+1]=v;triangles[k+2]=p[a+2];
   triangles[k+3]=vy/det;triangles[k+4]=-vx/det;triangles[k+5]=p[b+2]-p[a+2];
   triangles[k+6]=-uy/det;triangles[k+7]=ux/det;triangles[k+8]=p[h+2]-p[a+2];
   bounds[i]=l/tile;bounds[i+1]=r/tile;bounds[i+2]=lo/tile;bounds[i+3]=hi/tile;
   for(let row=bounds[i+2];row<=bounds[i+3];row++)
    for(let col=bounds[i];col<=bounds[i+1];col++)counts[row*rows+col+1]++;
   count++;
  }
 }
 for(let i=1;i<counts.length;i++)counts[i]+=counts[i-1];
 const ids=new Uint32Array(counts[rows*rows]),cursor=counts.slice();
 for(let n=0;n<count;n++){
  const i=n*4;
  for(let row=bounds[i+2];row<=bounds[i+3];row++)
   for(let col=bounds[i];col<=bounds[i+1];col++)ids[cursor[row*rows+col]++]=n*9;
 }
 const depth=new Float32Array(size*size),T=triangles;
 for(let v=0;v<size;v++){
  if(v%64===0)progress(.2+.8*v/size);
  for(let u=0;u<size;u++){
   const tileId=Math.floor(v/tile)*rows+Math.floor(u/tile);
   let closest=-1;
   for(let k=counts[tileId];k<counts[tileId+1];k++){
    const i=ids[k],dx=u+.5-T[i],dy=v+.5-T[i+1];
    const a=dx*T[i+3]+dy*T[i+4];
    if(a<0||a>1)continue;
    const b=dx*T[i+6]+dy*T[i+7];
    if(b<0||a+b>1)continue;
    closest=Math.max(closest,T[i+2]+a*T[i+5]+b*T[i+8]);
   }
   depth[v*size+u]=closest;
  }
 }
 const bytes=[...meshes.flatMap(m=>[m.positions,m.indices]),triangles,bounds,counts,ids,cursor,depth]
  .reduce((n,a)=>n+a.byteLength,0);
 return {depth,matrix,size,bytes};
}
if(typeof module!=='undefined')module.exports={trace};
else self.onmessage=({data})=>{
 const result=trace(data,progress=>self.postMessage({progress}));
 self.postMessage(result,[result.depth.buffer]);
};
