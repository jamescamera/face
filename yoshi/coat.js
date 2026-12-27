'use strict';
// Small software 3D renderer. A depth buffer shared by mesh, fur and whiskers
// lets the same articulated model run in browsers with WebGL disabled.
const norm=v=>{let l=1/(sqrt(v[0]**2+v[1]**2+v[2]**2)||1);return v.map(x=>x*l)};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const offset=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z];
function basis(y,p=0,r=0){
  let a=cos(y),b=sin(y),c=cos(p),d=sin(p),e=cos(r),f=sin(r);
  return [a*e+b*d*f,-a*f+b*d*e,b*c,c*f,c*e,-d,-b*e+a*d*f,b*f+a*d*e,a*c];
}
function mv(m,x,y,z){return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z]}
function turnPoint(m,p,x,y,z){return [p[0]+m[0]*x+m[1]*y+m[2]*z,p[1]+m[3]*x+m[4]*y+m[5]*z,p[2]+m[6]*x+m[7]*y+m[8]*z]}
const rgb=(r,g,b)=>0xff000000|(min(255,b)<<16)|(min(255,g)<<8)|min(255,r);
function makeCoat(file){
 const [,count,ntri]=new Uint32Array(file,0,4),idx=new Uint32Array(file,16+28*count,ntri);
 const raw=new DataView(file,16),head=new Float32Array(14*count);
 for(let i=0;i<count;i++){
   const j=i*28,k=i*14,kind=raw.getUint8(j+18)/50;
   const pale=kind?0:sm(104,150,raw.getUint8(j+15));
   for(let a=0;a<3;a++){
     head[k+a]=raw.getInt16(j+a*2,true)*3.6/32767;
     head[k+3+a]=raw.getInt8(j+6+a)/127;
     head[k+6+a]=raw.getInt8(j+9+a)/127;
     head[k+9+a]=mix(raw.getUint8(j+12+a),[242,241,240][a],pale);
   }
   head[k+12]=raw.getUint8(j+16)*.3/255*(1-raw.getUint8(j+17)/255);
   head[k+13]=clamp(raw.getInt8(j+19)*3.7/127*.537,.36,1);
 }
 const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
 let W,H,frame,px,depth,S,ox,oy,C,N,randomSeed;
 const vertices=new Float32Array(81000*12),faces=new Uint32Array(450000);
 let total,indices;
 const rand=()=>((randomSeed=Math.imul(1664525,randomSeed)+1013904223>>>0)/4294967296);
 function vertex(x,y,z,nx,ny,nz,r,g,b,dx,dy,dz,len,ao){
   const k=total++*12;
   const X=C[0]*x+C[1]*y+C[2]*z,Y=C[3]*x+C[4]*y+C[5]*z,Z=C[6]*x+C[7]*y+C[8]*z;
   const u=C[0]*nx+C[1]*ny+C[2]*nz,v=C[3]*nx+C[4]*ny+C[5]*nz,w=C[6]*nx+C[7]*ny+C[8]*nz;
   const rim=max(0,.56*u+.53*v-.65*w),key=max(0,.23-.59*u+.59*v+.51*w);
   let L=(.61+.444*key+.076*v+.27*rim)*ao*(.45+.55*sm(-.025,.32,y));
   let gloss=21*rim+7*max(0,1-abs(w))**3;
   if(len<0){L=1;gloss=0}
   vertices[k]=ox+X*S;vertices[k+1]=oy-Y*S;vertices[k+2]=Z;
   vertices[k+3]=r*L+gloss;vertices[k+4]=g*L+gloss;vertices[k+5]=b*L+gloss+(len<0?0:5*(1-key));
   dx=(dx+.48*nx)*len;dy=(dy+.48*ny)*len;dz=(dz+.48*nz)*len;
   vertices[k+6]=(C[0]*dx+C[1]*dy+C[2]*dz)*S;
   vertices[k+7]=-(C[3]*dx+C[4]*dy+C[5]*dz)*S;
   vertices[k+8]=C[6]*dx+C[7]*dy+C[8]*dz;
   vertices[k+9]=len;vertices[k+10]=w;vertices[k+11]=y;
 }
 function quad(a,b,c,d){
   faces[indices++]=a;faces[indices++]=b;faces[indices++]=c;
   faces[indices++]=a;faces[indices++]=c;faces[indices++]=d;
 }
 function raster(){
   const v=vertices;
   for(let f=0;f<indices;f+=3){
     let a=12*faces[f],b=12*faces[f+1],c=12*faces[f+2];
     if(v[a+10]<-.18&&v[b+10]<-.18&&v[c+10]<-.18)continue;
     const x=v[a],y=v[a+1],z=v[a+2];
     const ux=v[b]-x,uy=v[b+1]-y,uz=v[b+2]-z,vx=v[c]-x,vy=v[c+1]-y,vz=v[c+2]-z;
     let area=ux*vy-uy*vx;
     if(abs(area)<.00001)continue;
     const l=max(0,Math.ceil(min(x,v[b],v[c]))),r=min(W-1,Math.floor(max(x,v[b],v[c]))),
       top=max(0,Math.ceil(min(y,v[b+1],v[c+1]))),bottom=min(H-1,Math.floor(max(y,v[b+1],v[c+1])));
     const du=vy/area,dv=-uy/area;
     for(let j=top;j<=bottom;j++){
       let u=(l-x)*du-(j-y)*vx/area,t=(l-x)*dv+(j-y)*ux/area;
       for(let i=l,q=l+j*W;i<=r;i++,q++,u+=du,t+=dv){
         let s=1-u-t;
         if(u<-.00001||t<-.00001||s<-.00001)continue;
         let h=z+uz*u+vz*t;
         if(h<=depth[q])continue;
         depth[q]=h;
         px[q]=rgb((v[a+3]*s+v[b+3]*u+v[c+3]*t)*.936,(v[a+4]*s+v[b+4]*u+v[c+4]*t)*.936,(v[a+5]*s+v[b+5]*u+v[c+5]*t)*.936);
       }
     }
   }
   // Seed by triangle, not by frame. Fur stays attached through every pose.
   for(let f=0;f<indices;f+=3){
     let a=12*faces[f],b=12*faces[f+1],c=12*faces[f+2];
     if(v[a+9]<=0||v[a+10]<-.22)continue;
     randomSeed=Math.imul(f+77,16827337);
     const n=S<94?(f<ntri?1:3):(f<ntri?2:5);
     for(let h=0;h<n;h++){
       let u=rand(),t=rand();if(u+t>1){u=1-u;t=1-t}
       let s=1-u-t;
       const x=v[a]*s+v[b]*u+v[c]*t,y=v[a+1]*s+v[b+1]*u+v[c+1]*t,z=v[a+2]*s+v[b+2]*u+v[c+2]*t;
       const frac=.52+.65*rand(),jitter=S*v[a+9]*.29;
       const dx=frac*(v[a+6]*s+v[b+6]*u+v[c+6]*t)+jitter*(rand()-.5),
         dy=min((v[a+11]*s+v[b+11]*u+v[c+11]*t)*S,frac*(v[a+7]*s+v[b+7]*u+v[c+7]*t)+jitter*(rand()-.5)),
         dz=frac*(v[a+8]*s+v[b+8]*u+v[c+8]*t);
       const col=.864+.29*rand(),steps=1+Math.floor(max(abs(dx),abs(dy)));
       const r=(v[a+3]*s+v[b+3]*u+v[c+3]*t)*col,g=(v[a+4]*s+v[b+4]*u+v[c+4]*t)*col,bl=(v[a+5]*s+v[b+5]*u+v[c+5]*t)*col;
       for(let j=steps;j>0;j--){
         const p=j/steps,i=Math.floor(x+dx*p+.5),k=Math.floor(y+dy*p+.5);
         if(i<0||i>=W||k<0||k>=H)continue;
         const q=i+k*W,d=z+dz*p+.005;
         if(d<depth[q])continue;
         depth[q]=d;const lum=.87+.20*p;
         px[q]=rgb(r*lum,g*lum,bl*lum);
       }
     }
   }
 }
 function face(pose){
   const {h,blink,yaw,pitch,roll,t}=pose,m=basis(yaw,pitch,roll);
   N=m;
   const flick=sm(.27,0,abs((t%6)-2.86));
   for(let i=0;i<count;i++){
     let k=i*14,x=head[k],y=head[k+1],z=head[k+2];
     if(blink>.001&&z>.58&&abs(y)<.31){
       const a=abs(x)-.392,b=y-.115*a;
       const q=blink*sm(2.04,.965,sqrt((a/.159)**2+(b/.134)**2));
       const moved=mix(y,-.022+.78*a*a+.006*Math.sign(b),q);
       z+=sqrt(max(0,(z-.553)**2+y*y-moved*moved))-(z-.553);y=moved;
     }
     const twitch=flick && flick*sm(.66,1.1,y)*sm(.5,.85,x);
     x+=twitch*.084;y-=twitch*.046;
     const nx=head[k+3],ny=head[k+4],nz=head[k+5],dx=head[k+6],dy=head[k+7],dz=head[k+8];
     vertex(h[0]+m[0]*x+m[1]*y+m[2]*z,h[1]+m[3]*x+m[4]*y+m[5]*z,h[2]+m[6]*x+m[7]*y+m[8]*z,
       m[0]*nx+m[1]*ny+m[2]*nz,m[3]*nx+m[4]*ny+m[5]*nz,m[6]*nx+m[7]*ny+m[8]*nz,
       head[k+9],head[k+10],head[k+11],
       m[0]*dx+m[1]*dy+m[2]*dz,m[3]*dx+m[4]*dy+m[5]*dz,m[6]*dx+m[7]*dy+m[8]*dz,
       head[k+12]*.82,.58+.42*head[k+13]);
   }
   faces.set(idx);indices=ntri;
   for(const side of [-1,1]){
     const start=total;
     for(let j=0;j<=15;j++)for(let i=0;i<44;i++){
       let r=j/15*.216,x=r*cos(i*TAU/44),y=r*sin(i*TAU/44),z=sqrt(max(0,.215**2-r*r));
       const pos=turnPoint(m,h,side*.366+x,y,.553+z);
       const n=mv(m,x/.215,y/.215,z/.215);
       const nx=C[0]*n[0]+C[1]*n[1]+C[2]*n[2],ny=C[3]*n[0]+C[4]*n[1]+C[5]*n[2],nz=C[6]*n[0]+C[7]*n[1]+C[8]*n[2];
       const U=x-.018*side,V=y-.006;
       const radius=hypot(U,V),pupil=sm(.92,1.09,hypot(U/.073,V/.097));
       const gold=sm(.055,.115,radius),lum=pupil*(.84-.34*y/.15+.08*sin(89*i))*(.21+.79*sm(.157,.126,radius));
       const window=nz>.55?sm(.164,.068,abs(nx+.185))*sm(.157,.072,abs(ny-.182)):0;
       const sheen=window*219+max(0,ny)*29;
       vertex(...pos,...n,10+lum*(118+72*gold)+sheen,14+lum*(115+23*gold)+sheen*1.09,20+lum*54+sheen*1.21,0,0,0,-1,1);
       if(j){let k=start+j*44+i,k1=start+j*44+(i+1)%44;quad(k-44,k1-44,k1,k)}
     }
   }
 }
 function whiskers(pose){
   const h=pose.h;
   for(let s of [-1,1])for(let row=0;row<4;row++)for(let i=0;i<4;i++){
     const x=.155+.053*i+.015*row,y=-.477-row*.04-i*.012,z=.892-.24*x*x-.026*row;
     const L=(1.03+.14*sin(i*32+row*7))*(1-.095*row);
     const steps=Math.ceil(S*L*1.7);
     for(let k=0;k<steps;k++){
       const t=k/steps,p=turnPoint(N,h,s*(x+t*L),y+(.19-.18*row-.082*i)*t-(.245+.091*row)*t*t,z+t*(.45-.12*i)-.49*t*t);
       const v=mv(C,...p),a=Math.round(ox+v[0]*S),b=Math.round(oy-v[1]*S),q=b*W+a;
       if(a<0||a>=W||b<0||b>=H||v[2]<depth[q]-.008)continue;
       const c=px[q],alpha=.44*(1-t*t);
       px[q]=c?rgb(mix(c&255,255,alpha),mix((c>>8)&255,253,alpha),mix((c>>16)&255,250,alpha)):((alpha*255)<<24)|0xfbfefe;
     }
   }
 }
 // Sweep an elliptical coat along an articulated centreline. Parallel
 // transport keeps the rings continuous even when the tail curls overhead.
 function sweep(knots,sides,steps,part,side=0){
   const end=knots.length-1,rows=end*steps,start=total;
   let points=[],axis=[1,0,0];
   for(let j=0;j<=rows;j++){
     const i=min(end-1,j/steps|0),u=j/steps-i,A=knots[max(i-1,0)],B=knots[i],D=knots[i+1],E=knots[min(end,i+2)];
     points.push(B.map((b,k)=>b+.5*u*(D[k]-A[k]+u*(2*A[k]-5*b+4*D[k]-E[k]+u*(3*b-3*D[k]+E[k]-A[k])))));
   }
   for(let j=0;j<=rows;j++){
     const prev=points[max(0,j-1)],next=points[min(rows,j+1)],p=points[j],f=j/rows;
     const diff=sub(next.slice(0,3),prev),dist=hypot(...diff)||.001,dir=diff.map(k=>k/dist);
     const up=norm(cross(dir,axis));axis=norm(cross(up,dir));
     for(let i=0;i<sides;i++){
       const ang=TAU*i/sides,ca=cos(ang),sa=sin(ang);
       let R=max(.001,p[3]),T=max(.001,p[4]);
       const slope=(ca*ca*(next[3]-prev[3])+sa*sa*(next[4]-prev[4]))/dist;
       const ax=ca*R,ay=sa*T,w=ca*T/R;
       const x=p[0]+axis[0]*ax+up[0]*ay,y=p[1]+axis[1]*ax+up[1]*ay,z=p[2]+axis[2]*ax+up[2]*ay;
       const nx=axis[0]*w+up[0]*sa-dir[0]*slope,ny=axis[1]*w+up[1]*sa-dir[1]*slope,nz=axis[2]*w+up[2]*sa-dir[2]*slope;
       const il=1/(sqrt(nx*nx+ny*ny+nz*nz)||1);
       const mottling=sin(7*ang+3*sin(f*9))*sin(f*31+ang*4);
       let l=1+.037*mottling+.022*sin(ang*18+f*49)+.05*rand(),white=0,len=.103,ao=.96;
       let d=dir;
       if(part==='body'){
         white=sm(.1,-.56,sa+.12*sin(ang*9)+.13*mottling)*sm(.50,.69,f)+sm(-.52,-.82,sa)*sm(.19,.54,f);
         d=[.21*ca,-.67,-.69];ao*=.79+.21*sm(-1,.5,ny*il);len=.137;
       }else if(part==='neck'){
         white=sm(.30,-.18,sa+.136*mottling-.13*ca);d=[ca*.44,-1,-.17];
         ao*=1-.24*sm(.5,.9,f);len=.133;
       }else if(part==='leg'||part==='rear'){
         white=part==='leg'?sm(.693,.627,f+.034*mottling+.058*side*ca):sm(.892,.834,f+.027*ca);
         white=1-white;
         ao*=.69+.31*sm(-.86,.38,ca*side);len=.06+.058*(1-f);l-=.048*sin(26*f+ca);
       }else if(part==='toe'){
         white=1;len=.041;ao*=.89+.09*sa;
       }else if(part==='tail'){
         l-=.049*sin(f*47+ca);len=.135;
       }
       white=clamp(white);
       vertex(x,max(.006,y),z,nx*il,ny*il,nz*il,mix(119*l,236*l,white),mix(112*l,233*l,white),mix(111*l,231*l,white),d[0],d[1],d[2],len,ao);
       if(j){const k=start+j*sides+i,q=start+j*sides+(i+1)%sides;quad(k-sides,q-sides,q,k)}
     }
   }
 }
 function body(pose){
   const {hip:H,chest:B,h,feet,tail,s,d,b,t}=pose;
   const trunk=(f,x,y,z,r,l)=>[...offset(blend(H,B,f),x,y,z),r,l];
   const breath=.021*sin(3*t);
   sweep([trunk(0,0,0,-.926,.003,.003),trunk(0,0,0,-.78,.50,.54),trunk(0,0,0,-.41,.79,.884),
     trunk(0,0,0,0,.89,.992),trunk(.30,0,-.095,0,.946,1.052),trunk(.60,0,-.066,0,.907+breath,1.066+breath),
     trunk(.94,0,0,0,.819,.962),trunk(1,0,.01,.37,.685,.804),trunk(1,0,.05,.63,.42,.55),trunk(1,0,.07,.79,.002,.002)],64,4,'body');
   sweep([[...offset(B,0,-.64,-.32),.31,.38],[...offset(B,0,-.17,-.18),.774,.817],
      [...blend(B,h,.36),.76,.82],[...blend(B,h,.76),.674,.695],[...h,.52,.53]],56,5,'neck');
   for(let i=0;i<4;i++){
     const side=i%2?-1:1,P=feet[i],front=i<2;
     const top=offset(front?B:H,side*(front?.486:.494),front?.167+side*pose.scapula:.23-side*pose.scapula*.63,front?.014+side*pose.scapula:-.08);
     const foot=offset(P,0,.11,-.106),L=sub(foot,top);
     const hinge=clamp(1.28-.44*hypot(...L),.13,.93);
     if(front){
       const elbow=offset(blend(top,foot,.458),.046*side,0,-hinge*.88-.20*P[1]);
       const wrist=offset(blend(elbow,foot,.84),0,.012,-.049);
       sweep([[...offset(top,0,.455,0),.005,.005],[...top,.361,.402],
         [...blend(top,elbow,.51),.379,.406],[...elbow,.286,.285],
         [...blend(elbow,wrist,.54),.215,.233],[...wrist,.18,.19],[...foot,.184,.171],[...P,.143,.114]],28,3,'leg',side);
     }else{
       const knee=offset(blend(top,foot,.376),side*(.08+.16*s),.046,.295+.55*hinge);
       const heel=offset(blend(top,foot,.749),side*.075,-.066,-.229-.49*hinge);
       sweep([[...offset(top,0,.52,0),.003,.003],[...top,.405,.536],
        [...blend(top,knee,.55),.456,.563],[...knee,.396,.48],[...blend(knee,heel,.56),.295,.344],
        [...heel,.195,.217],[...blend(heel,foot,.64),.168,.167],[...foot,.17,.175],[...P,.132,.117]],32,3,'rear',side);
     }
     sweep([[...offset(P,0,.03,-.29),.004,.004],[...offset(P,0,.026,-.185),.205,.17],
       [...P,.233,.183],[...offset(P,0,-.021,.138),.22,.145],[...offset(P,0,-.037,.245),.006,.006]],24,3,'toe');
     for(let u=-1.5;u<=1.5;u++){
       const p=offset(P,u*.109,-.041,.148-.036*abs(u));
       sweep([[...offset(p,0,0,-.079),.024,.034],[...offset(p,0,0,.05),.073,.106],[...offset(p,0,-.012,.132),.009,.013]],10,3,'toe');
     }
   }
   let rings=tail.map((p,i)=>{let r=.168+.027*sin(PI*i/16)-.042*sm(12,16,i);return [...p,r,r]});
   const tip=tail.at(-1),v=norm(sub(tip,tail.at(-2)));
   rings.push([...tip.map((x,i)=>x+v[i]*.118),.015,.015]);
   sweep(rings,21,2,'tail');
 }
 return function draw(context,pose,angle,pitch,size,x,y,quality=1,density=size){
   // Rasterise just the cat's bounding box at a stable sampling density.
   const side=clamp(Math.ceil(density*quality),36,156);
   S=side;ox=4.5*S;oy=6.26*S;
   if(W!==9*S){
     W=sheet.width=9*S;H=sheet.height=9*S;
     frame=ctx.createImageData(W,H);px=new Uint32Array(frame.data.buffer);depth=new Float32Array(W*H);
   }
   
   const a=basis(angle);
   C=[a[0],0,a[2],sin(pitch)*sin(angle),cos(pitch),-sin(pitch)*cos(angle),-cos(pitch)*sin(angle),sin(pitch),cos(pitch)*cos(angle)];
   total=indices=0;randomSeed=932;px.fill(0);depth.fill(-10);
   face(pose);body(pose);raster();whiskers(pose);
   ctx.putImageData(frame,0,0);
   context.drawImage(sheet,x-ox*size/S,y-oy*size/S,W*size/S,H*size/S);
 };
}
