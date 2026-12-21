'use strict';

// Hair thinner than a pixel. Each strand is a ribbon that the vertex shader
// turns to face the camera. It never gets narrower than about a pixel on screen;
// the missing width becomes transparency, so fine hair fades instead of breaking
// into dots. Layout per vertex: position, [side, radius, fade], [-1, shade], tangent.
const RIBBON=11;
function writeRibbon(out,at,points,count,radius,shade,taper=1){
 let n=at;
 for(let i=0;i<count;i++){
  const t=i/(count-1),a=3*Math.max(0,i-1),b=3*Math.min(count-1,i+1),p=3*i;
  const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2],l=Math.hypot(x,y,z)||1;
  const r=radius*(1-taper*.8*t*t*t),fade=Math.min(1,t*9+.1)*Math.min(1,(1-t)*3.4),s=shade*(.45+.55*Math.min(1,t*3.7));
  for(let side=-1;side<=1;side+=2){
   out[n]=points[p];out[n+1]=points[p+1];out[n+2]=points[p+2];
   out[n+3]=side;out[n+4]=r;out[n+5]=fade;
   out[n+6]=-1;out[n+7]=s;
   out[n+8]=x/l;out[n+9]=y/l;out[n+10]=z/l;
   n+=RIBBON;
  }
 }
 return n;
}
function ribbonIndices(strands){
 const list=[];
 let v=0;
 for(const count of strands){
  for(let i=1;i<count;i++,v+=2)list.push(v,v+1,v+2,v+1,v+3,v+2);
  v+=2;
 }
 return new Uint32Array(list);
}
function ribbonVAO(data,indices,usage){
 const vao=gl.createVertexArray(),buffer=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,usage);
 for(const [slot,size,offset] of [[0,3,0],[1,3,3],[2,2,6],[3,3,8]]){
  gl.vertexAttribPointer(slot,size,gl.FLOAT,false,4*RIBBON,offset*4);gl.enableVertexAttribArray(slot);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 return {vao,buffer,count:indices.length};
}
// Loose hairs from the groom, bound to the head joint.
function createFlyaways(strands){
 const data=new Float32Array(strands.reduce((n,s)=>n+s.points.length/3*2*RIBBON,0));
 let at=0;
 for(const s of strands)at=writeRibbon(data,at,s.points,s.points.length/3,s.radius,Math.min(1.5,s.shade));
 return ribbonVAO(data,ribbonIndices(strands.map(s=>s.points.length/3)),gl.STATIC_DRAW);
}
// Moustache and eyebrows, rooted in the skin so they follow every expression.
// Roots are scattered over the mesh and kept where the skin map is dark, which
// reproduces the outline and density of the photographed hair.
function createWhiskers(rig,triangles,uv,map){
 let seed=905;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const {base}=rig,roots=[];
 const luma=(u,v)=>{
  const x=clamp(Math.floor(u*map.width),0,map.width-1),y=clamp(Math.floor(v*map.height),0,map.height-1),i=4*(y*map.width+x);
  return (.25*map.data[i]+.65*map.data[i+1]+.1*map.data[i+2])/255;
 };
 for(let f=0;f<triangles.length;f+=3){
  const [a,b,c]=[triangles[f]*3,triangles[f+1]*3,triangles[f+2]*3];
  const cx=(base[a]+base[b]+base[c])*333.33,cy=(base[a+1]+base[b+1]+base[c+1])*333.33,cz=(base[a+2]+base[b+2]+base[c+2])*333.33;
  const side=Math.abs(cx),lip=side<45&&cy<-8&&cy>-60&&cz>70,brow=side>5&&side<62&&cy>40&&cy<82&&cz>62;
  if(!lip&&!brow)continue;
  const ux=base[b]-base[a],uy=base[b+1]-base[a+1],uz=base[b+2]-base[a+2],vx=base[c]-base[a],vy=base[c+1]-base[a+1],vz=base[c+2]-base[a+2];
  const area=.5e6*Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
  const wanted=area*(lip?1.45:1.15);
  for(let n=Math.floor(wanted+random());n>0;n--){
   let i=random(),j=random();if(i+j>1){i=1-i;j=1-j}
   const k=1-i-j,at=o=>1000*(k*base[a+o]+i*base[b+o]+j*base[c+o]);
   const x=at(0),y=at(1),m=Math.abs(x),s=Math.sign(x)||1;
   const tone=luma(k*uv[a/3*2]+i*uv[b/3*2]+j*uv[c/3*2],k*uv[a/3*2+1]+i*uv[b/3*2+1]+j*uv[c/3*2+1]);
   if(tone>(lip?.31:.27)+.05*random())continue;
   // The lid crease is dark too, but it lies below the brow.
   if(brow&&!lip&&(y<50-.35*Math.max(0,m-40)||y>72))continue;
   // Neighbouring hairs lean together in small tufts.
   const tuft=Math.sin(x*1.9+3*Math.sin(y*.7))*Math.cos(y*1.3+x*.45);
   let dir,length,lift,radius;
   if(lip){
    const arch=y+28+13*(m/42)**2;
    if(arch<-10.5||arch>11.5)continue;
    dir=[s*(.10+1.05*m/42)+.30*tuft+.62*(random()-.5),-1+.30*m/42,.16];
    // Trim towards the lip line so the mouth stays visible.
    length=(4.2+3.8*random())*(arch<-3?.72:1);lift=.15+.20*random()+.10*tuft;radius=.038+.060*random()**2;
   }else{
    const t=clamp((m-10)/44,0,1);
    dir=[s*(.40+.85*t)+.22*(random()-.5),1.0-1.75*t+.35*(random()-.5),0];
    length=(4.0+3.2*random())*(1-.25*t);lift=.10+.14*random();radius=.040+.030*random();
   }
   roots.push({a,b,c,i,j,k,dir,length:length/1000,lift,radius:radius/1000,
    shade:(lip?.62+.28*tuft:.40)+(lip?1.5:.9)*random()**3,bend:(random()-.5)*.55});
  }
 }
 const COUNT=4,data=new Float32Array(roots.length*COUNT*2*RIBBON),blank=new Float32Array(COUNT*3);
 // Width, fade and shade never change. Each update writes position and tangent.
 roots.reduce((at,r)=>writeRibbon(data,at,blank,COUNT,r.radius,r.shade),0);
 const mesh=ribbonVAO(data,ribbonIndices(roots.map(()=>COUNT)),gl.DYNAMIC_DRAW);
 function update(){
  const {pos,nrm,head:H}=rig;
  let at=0;
  for(const r of roots){
   const {a,b,c,i,j,k,dir,length,lift,bend}=r;
   let nx=k*nrm[a]+i*nrm[b]+j*nrm[c],ny=k*nrm[a+1]+i*nrm[b+1]+j*nrm[c+1],nz=k*nrm[a+2]+i*nrm[b+2]+j*nrm[c+2];
   const n=1/(Math.hypot(nx,ny,nz)||1);nx*=n;ny*=n;nz*=n;
   let tx=H[0]*dir[0]+H[4]*dir[1]+H[8]*dir[2],ty=H[1]*dir[0]+H[5]*dir[1]+H[9]*dir[2],tz=H[2]*dir[0]+H[6]*dir[1]+H[10]*dir[2];
   const d=tx*nx+ty*ny+tz*nz;tx-=d*nx;ty-=d*ny;tz-=d*nz;
   const l=1/(Math.hypot(tx,ty,tz)||1);tx*=l;ty*=l;tz*=l;
   const bx=ny*tz-nz*ty,by=nz*tx-nx*tz,bz=nx*ty-ny*tx;
   const x=k*pos[a]+i*pos[b]+j*pos[c],y=k*pos[a+1]+i*pos[b+1]+j*pos[c+1],z=k*pos[a+2]+i*pos[b+2]+j*pos[c+2];
   for(let q=0;q<COUNT;q++){
    const t=q/(COUNT-1),f=length*t,up=length*lift*t*(2-1.25*t)-.00008,w=length*bend*t*t;
    // The tangent is the derivative of that curve.
    const du=lift*(2-2.5*t),dw=2*bend*t,s=1/Math.sqrt(1+du*du+dw*dw);
    for(let side=0;side<2;side++){
     data[at]=x+tx*f+nx*up+bx*w;data[at+1]=y+ty*f+ny*up+by*w;data[at+2]=z+tz*f+nz*up+bz*w;
     data[at+8]=s*(tx+nx*du+bx*dw);data[at+9]=s*(ty+ny*du+by*dw);data[at+10]=s*(tz+nz*du+bz*dw);
     at+=RIBBON;
    }
   }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
 }
 return {...mesh,update,strands:roots.length};
}
if(typeof module!=='undefined')module.exports={RIBBON,writeRibbon,ribbonIndices};
