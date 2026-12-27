// Sculpt Yoshi as a signed distance field, then write yoshi/yoshi.bin.
// Right-handed, Y up, +X is his left. One unit is half the width of his head.
// node tools/build_yoshi.cjs [--draft]
'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const {abs,min,max,hypot,sqrt,exp,sin,cos,PI,floor,atan2,round}=Math;
const mobileHead=process.argv.includes('--head');
const draft=process.argv.includes('--draft');
const clamp=(t,a=0,b=1)=>t<a?a:t>b?b:t;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)};
const bump=(...a)=>exp(-a.reduce((s,x)=>s+x*x,0));
const unit=v=>{const l=hypot(...v)||1;return v.map(x=>x/l)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

// Value noise, stable between runs.
function hash(i,j,k){let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(k,1440662683)|0;
  h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
function noise(x,y,z){
  const i=floor(x),j=floor(y),k=floor(z);let a=x-i,b=y-j,c=z-k;
  a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
  const e=(p,q)=>mix(hash(i,j+p,k+q),hash(i+1,j+p,k+q),a);
  return mix(mix(e(0,0),e(1,0),b),mix(e(0,1),e(1,1),b),c)*2-1;
}

// Primitives and blends.
function ell(x,y,z,rx,ry,rz){
  const a=hypot(x/rx,y/ry,z/rz),b=hypot(x/rx/rx,y/ry/ry,z/rz/rz);
  return b<1e-6?-min(rx,ry,rz):a*(a-1)/b;
}
function limb(x,y,z,a,b,ra,rb){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const t=clamp(((x-a[0])*dx+(y-a[1])*dy+(z-a[2])*dz)/(dx*dx+dy*dy+dz*dz));
  return hypot(x-a[0]-dx*t,y-a[1]-dy*t,z-a[2]-dz*t)-mix(ra,rb,t);
}
const join=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25};
const cut=(a,b,k)=>-join(-a,b,k);

// Eyes: centre, ball radius, and the lid opening in eye space.
const eye={x:.366,y:0,z:.553,r:.215,yaw:.17};
function eyeLocal(x,y,z){
  const s=x<0?-1:1,px=abs(x)-eye.x,pz=z-eye.z,c=cos(eye.yaw),q=sin(eye.yaw);
  return [px*c-pz*q,y-eye.y,px*q+pz*c,s];
}
function opening(h,k){
  // Outer edge positive h. The inner corner drops towards the nose.
  const lift=k-.115*h+.003;
  const upper=lift>0?.124:.131;
  const main=(hypot(h/.150,lift/upper)-1)*.13;
  const corner=(hypot((h+.124)/.048,(k+.060)/.030)-1)*.034;
  return join(main,corner,.045);
}
// Ears: a cupped rounded triangle in its own plane.
const earI=[.33,.68,.12],earO=[.965,.38,-.33],earT=[.976,1.165,-.045];
const earN=unit(cross(sub(earO,earI),sub(earT,earI)));
const earA=unit(sub(earO,earI)),earB=cross(earN,earA);
const flat2=p=>[dot(sub(p,earI),earA),dot(sub(p,earI),earB)];
const tri=[[.11,-.12],[flat2(earO)[0]-.10,-.10],flat2(earT)];
{const c=[.28,.2],t=tri[2],l=hypot(t[0]-c[0],t[1]-c[1]);t[0]-=(t[0]-c[0])/l*.135;t[1]-=(t[1]-c[1])/l*.135}
function tri2(a,b){
  let best=1e9,inside=true;
  for(let i=0;i<3;i++){
    const p=tri[i],q=tri[(i+1)%3],ex=q[0]-p[0],ey=q[1]-p[1],wx=a-p[0],wy=b-p[1];
    const t=clamp((wx*ex+wy*ey)/(ex*ex+ey*ey));
    best=min(best,hypot(wx-ex*t,wy-ey*t));
    if(ex*wy-ey*wx<0)inside=false;
  }
  return (inside?-best:best)-.120;
}
function earLocal(x,y,z){
  const q=[abs(x)-earI[0],y-earI[1],z-earI[2]];
  return [dot(q,earA),dot(q,earB),dot(q,earN)];
}
function earSheet(a,b){ // forward cup, deepest at the base
  const mid=mix(.29,tri[2][0],clamp(b/.6)),w=mix(.31,.10,clamp(b/.62));
  const t=(a-mid)/w;
  return .115*t*t*(1-.35*clamp(b/.6))-.10-.05*(1-clamp(b/.5));
}
function earDist(x,y,z){
  const [a,b,c]=earLocal(x,y,z),edge=tri2(a,b);
  const wall=abs(c-earSheet(clamp(a,-.02,.64),clamp(b,-.1,.75)))*.72-.022-.014*(1-clamp(b/.6));
  const m=max(edge,wall),o=hypot(max(edge+.012,0),max(wall+.012,0))-.012;
  return max(m,o)>0?max(o,min(m,0)):m;
}
const nostril=(x,y,z)=>{
  // A comma: round beside the column, then a slit running outward and up.
  const a=abs(x);
  return join(ell(a-.056,y+.412,z-1.075,.021,.023,.075),
    limb(a,y,z,[.062,-.408,1.05],[.118,-.392,.985],.013,.007),.02);
};
const lipY=a=>-.600-.062*sin(min(PI,a*7.0))-.12*max(0,a-.2);
function headDist(x,y,z){
  const a=abs(x);
  let d=ell(x,y-.13,z+.14,.80,.632,.76);                                  // cranium
  d=join(d,ell(a-.39,y-.33,z+.10,.35,.355,.46),.20);                       // broad crown between the ears
  d=join(d,ell(a-.49,y-.08,z+.03,.375,.46,.52),.22);                      // temples
  d=join(d,ell(a-.489,y+.305,z-.067,.508,.479,.631),.24);                   // cheeks
  d=join(d,ell(x,y-.10,z-.25,.62,.52,.455),.20);                          // brow and face
  d=join(d,ell(a-.37,y-.187,z-.526,.254,.086,.134),.13);                    // brow ridge
  d=join(d,ell(a-.30,y+.30,z-.53,.33,.22,.29),.16);                       // under the eye
  d=join(d,ell(x,y+.17,z-.64,.185,.30,.215),.13);                         // broad short bridge
  d=join(d,ell(a-.16,y+.505,z-.693,.266,.162,.225),.13);                  // whisker pads
  d=join(d,ell(a-.39,y+.50,z-.42,.303,.248,.315),.18);                       // jowl meets muzzle
  d=join(d,ell(x,y+.70,z-.42,.444,.20,.368),.16);                           // jaw
  d=join(d,ell(x,y+.672,z-.605,.28,.16,.22),.10);                       // chin
  // lids
  const [h,k,f]=eyeLocal(x,y,z);
  const ball=hypot(h,k,f);
  d=join(d,ball-eye.r-.022,.07);
  if(f>0){
    const o=opening(h,k);
    d=cut(d,max(o,eye.r-.09-ball),.022);
  }
  // nose leather, nostrils and the seam down to the lips
  z+=.055;
  let n=ell(x,y+.383,z-.955,.112,.056,.105);
  n=join(n,ell(a-.082,y+.392,z-.950,.052,.040,.075),.035);
  n=join(n,limb(x,y,z,[0,-.41,.985],[0,-.505,.955],.052,.018),.03);
  d=join(d,n,.022);
  d=cut(d,nostril(x,y,z),.012);
  if(z>.6){
    d+=.020*bump(x/.011,(y+.545)/.045)+.006*bump(x/.008,(y+.45)/.05);
    d+=.026*bump((y-lipY(a))/.015)*smooth(.34,.22,a);
  }
  z-=.055;
  if(y>.05)d=join(d,earDist(x,y,z),.10);
  return d;
}
const floorY=-3.32;
const tail=[[.2,-2.85,-1.95],[.85,-3.08,-1.98],[1.38,-3.12,-1.62],[1.61,-3.13,-1.10],[1.68,-3.13,-.46],[1.63,-3.13,.12],[1.43,-3.14,.58],[1.11,-3.15,.81]];
function bodyDist(x,y,z){
  const a=abs(x);
  let d=limb(x,y,z,[0,-.45,-.2],[0,-1.25,-.14],.689,.745);                   // neck ruff
  d=join(d,limb(x,y,z,[0,-.05,-.38],[0,-1.35,-.60],.60,.805),.25);           // nape, straight into the back
  d=join(d,ell(x,y+1.61,z-.015,.845,.905,.675),.285);                           // chest
  let b=join(ell(x,y+2.02,z+.82,1.07,1.22,1.0),ell(x,y+2.55,z+1.05,1.13,.80,.98),.4);
  b=join(b,ell(x,y+1.56,z+.45,.94,.81,.74),.45);
  d=join(d,b,.35);
  d=join(d,ell(a-.788,y+2.60,z+.66,.503,.73,.862),.17);                       // haunches
  // Loose skin folds where the neck meets the shoulder.
  if(a>.35&&y>-1.9&&y<-.8)d+=.021*sin(25*(y*.85+z*.55)+2.4*noise(x*3,y*3,z*3))*bump((a-.80)/.28,(y+1.36)/.27,(z-.05)/.36);
  // His right forepaw rests slightly ahead of his left.
  const reach=.085*smooth(-2.10,-3.06,y)*smooth(.05,.39,z)*smooth(0,-.25,x);
  z-=reach;
  let leg=join(limb(a,y,z,[.56,-1.737,.272],[.435,-2.47,.454],.365,.261),
    limb(a,y,z,[.435,-2.47,.454],[.397,-3.086,.515],.25,.197),.10);
  leg=join(leg,ell(a-.414,y+3.169,z-.653,.232,.185,.269),.13);
  for(let i=0;i<4;i++){
    const t=i-1.5;
    leg=join(leg,ell(a-.424-t*.113,y+3.216+abs(t)*.009,z-.856+abs(t)*.055,.080,.131,.127),.035);
  }
  z+=reach;
  d=join(d,leg,.157);
  let foot=limb(a,y,z,[1.0,-3.13,-.55],[1.05,-3.16,.10],.189,.183);
  for(let i=0;i<4;i++){
    const t=i-1.5;
    foot=join(foot,ell(a-1.055-t*.092,y+3.23,z-.226+abs(t)*.035,.064,.107,.104),.036);
  }
  d=join(d,foot,.08);
  let t=1e9;
  for(let i=0;i<tail.length-1;i++)t=join(t,limb(x,y,z,tail[i],tail[i+1],.173+.006*min(i,7-i),.173+.006*min(i+1,6-i)),.067);
  d=join(d,t,.05);
  return cut(d,y-floorY,.044);
}
function dist(x,y,z){
  if(mobileHead)return headDist(x,y,z);
  let d=1e9;
  if(y>-1.6)d=headDist(x,y,z);
  if(y<.6){const b=bodyDist(x,y,z);d=y>-1.6?join(d,b,.138):b}
  return d;
}
function grad(x,y,z,e=.004){
  return unit([dist(x+e,y,z)-dist(x-e,y,z),dist(x,y+e,z)-dist(x,y-e,z),dist(x,y,z+e)-dist(x,y,z-e)]);
}

// Surface nets over a tensor grid that is dense around the face, nose and paws.
function axis(lo,hi,step){const a=[lo];while(a[a.length-1]<hi)a.push(a[a.length-1]+step(a[a.length-1]));return a}
const q=mobileHead?1.73:draft?1.5:1;
const X=axis(-2.05,2.1,x=>q*(abs(x)<.17?.0115:abs(x)<.56?.017:abs(x)<1.04?.0185:.045));
const Y=axis(-3.42,1.24,y=>q*(y<-3.0?.028:y<-1.05?.045:y<-.68?.026:y<-.31?.0115:y<.22?.015:.019));
const Z=axis(-2.35,1.16,z=>q*(z<-.45?.05:z<-.32?.030:z<.25?.021:z<.6?.024:.0145));
const nx=X.length,ny=Y.length,nz=Z.length;
if(isMainThread)console.log('grid',nx,ny,nz,(nx*ny*nz/1e6).toFixed(1)+'M');
// Visibility in nine spherical harmonics, traced through a cached field.
const cs=.05,gx=88,gy=100,gz=78,ox=-2.2,oy=-3.6,oz=-2.6,G=isMainThread?null:new Float32Array(workerData.G);
function field(x,y,z){
  x=(x-ox)/cs;y=(y-oy)/cs;z=(z-oz)/cs;
  if(x<0||y<0||z<0||x>=gx-1||y>=gy-1||z>=gz-1)return 9;
  const i=x|0,j=y|0,k=z|0,a=x-i,b=y-j,c=z-k,o=(j*gz+k)*gx+i,r=gx,s=gx*gz;
  return mix(mix(mix(G[o],G[o+1],a),mix(G[o+s],G[o+s+1],a),b),mix(mix(G[o+r],G[o+r+1],a),mix(G[o+r+s],G[o+r+s+1],a),b),c);
}
const sh=([x,y,z])=>[.282095,.488603*y,.488603*z,.488603*x,1.092548*x*y,1.092548*y*z,.315392*(3*z*z-1),1.092548*x*z,.546274*(x*x-y*y)];
const rays=[];
{const n=draft?48:160;for(let i=0;i<n;i++){const y=1-(2*i+1)/n,r=sqrt(1-y*y),a=i*2.399963;const v=[r*cos(a),y,r*sin(a)];rays.push([v,sh(v)])}}
function visibility(p,n){
  const c=new Float64Array(9);
  for(const [v,b] of rays){
    const nl=dot(v,n);
    let soft=1,t=.05;
    for(let i=0;i<26&&t<2.6;i++){
      const d=field(p[0]+n[0]*.06+v[0]*t,p[1]+n[1]*.06+v[1]*t,p[2]+n[2]*.06+v[2]*t);
      soft=min(soft,.5+.5*clamp(d/(.18*t+.012),-1,1));
      if(soft<=0)break;t+=max(.03,abs(d)*.9);
    }
    soft*=smooth(-.35,.3,nl);
    for(let k=0;k<9;k++)c[k]+=soft*b[k];
  }
  return Array.from(c,x=>x*4*PI/rays.length);
}

// Markings. A white map and a grey ground, traced from his photographs.
function polygon(pts,x,y){
  let d=1e9,s=1;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const [ax,ay]=pts[i],[bx,by]=pts[j],ex=bx-ax,ey=by-ay,wx=x-ax,wy=y-ay;
    const t=clamp((wx*ex+wy*ey)/(ex*ex+ey*ey));d=min(d,hypot(wx-ex*t,wy-ey*t));
    const c1=y>=ay,c2=y<by,c3=ex*wy>ey*wx;if((c1&&c2&&c3)||(!c1&&!c2&&!c3))s=-s;
  }
  return s*d; // negative inside
}
const muzzle=[[0,-.50],[-.03,-.455],[-.09,-.425],[-.20,-.420],[-.32,-.435],[-.395,-.49],[-.42,-.58],[-.465,-.67],[-.505,-.79],[-.58,-.92],[-.75,-1.2],[.62,-1.2],[.50,-.96],[.445,-.83],[.37,-.72],[.27,-.66],[.16,-.625],[.07,-.565],[.02,-.52]];
function curve(table,y){ // descending y
  for(let i=1;i<table.length;i++)if(y>table[i][0]){const [a,u]=table[i-1],[b,v]=table[i];return mix(v,u,clamp((y-b)/(a-b)))}
  return table[table.length-1][1];
}
// Bib half-angle around the neck: his right, then his left.
const bibR=[[-.6,2.0],[-1.0,1.85],[-1.25,1.42],[-1.45,1.07],[-1.7,.80],[-2.0,.61],[-2.4,.52],[-3,.46]];
const bibL=[[-.6,1.75],[-1.0,1.55],[-1.2,1.05],[-1.45,.83],[-1.7,.72],[-2.0,.64],[-2.4,.42],[-3,.4]];
function part(p){ // which limb a point belongs to
  const [x,y,z]=p,a=abs(x);
  const head=y>-1.5?headDist(x,y,z):9,ear=y>.2?earDist(x,y,z):9;
  let t=9;for(let i=0;i<tail.length-1;i++)t=min(t,limb(x,y,z,tail[i],tail[i+1],.18,.19));
  const lz=z-.085*smooth(-2.10,-3.06,y)*smooth(.05,.39,z)*smooth(0,-.25,x);
  const leg=min(limb(a,y,lz,[.56,-1.737,.272],[.435,-2.47,.454],.365,.261),limb(a,y,lz,[.435,-2.47,.454],[.397,-3.086,.515],.25,.197),ell(a-.415,y+3.17,z-.70,.255,.197,.405));
  const foot=limb(a,y,z,[1.0,-3.13,-.55],[1.05,-3.16,.18],.17,.17);
  return {head:head<.03,ear:ear<.02&&ear<head+.02,tail:t<.058,leg:(leg<.05||y<-2.91&&a<.75)&&z>0,foot:foot<.06||y<-2.98&&z>-.18&&z<.38&&a>.76&&a<1.29,headGap:head};
}
function markings(p,n,w){
  const [x,y,z]=p,a=abs(x);
  let white=-1;                                  // signed, positive is white
  if(w.head){if(z>.12)white=-polygon(muzzle,x,y)}
  else if(!w.tail){
    const az=atan2(x,z+.25),limit=az<0?curve(bibR,y):curve(bibL,y);
    white=(limit-abs(az))*.8+.045*noise(x*7,y*6,z*7)+.024*noise(x*18,y*19,z*18);
    if(y<-1.9)white=max(white,min(.335-a,.18+z));
    if(y>-1.3&&z<-.55)white=-1;
    if(w.leg){
      const wrist=(x<0?-2.50:-2.42)+.05*sin(5*x+1);
      const sock=wrist-y-(x>0?.22*smooth(.38,.62,a):.06*smooth(.4,.65,a));
      white=max(sock,min(white,((x<0?.29:.36)-a)*.9));
    }else if(y<-2.3&&white<0)white=-1;
    if(w.foot&&y<-2.9)white=max(white,z+.12);
  }
  // Warm lilac ground with a faint tabby ghost.
  let l=1+.055*noise(x*2.3+4,y*2.3,z*2.3)+.06*noise(x*6,y*6+9,z*6)+.07*noise(x*17,y*11,z*13)*(w.head?1:.5);
  if(w.head){
    const front=smooth(.1,.5,z);
    l+=.17*bump(x/.12,(y+.23)/.17)*smooth(.6,.8,z);                          // pale bridge
    l+=.15*bump((a-.44)/.20,(y+.19)/.06)+.085*bump((a-.33)/.17,(y-.185)/.045); // eye surrounds
    l-=.10*bump(x/.10,(y-.16)/.18);
    // Wavering brow stripes that open towards the crown.
    const fan=x/(.62+.55*clamp(y)),wander=.55*noise(x*4,y*5,3)+.35*noise(x*9,y*3,7);
    l+=.102*(.65+.6*noise(x*7,y*4,11))*sin(fan*39+wander*4.5)*smooth(.10,.28,y)*smooth(.62,.35,a)*front;
    // Cheek bars sweep back from the eye.
    const bar=y+.05+.18*(a-.5)+.05*noise(x*5,y*5,z*5);
    l-=.24*bump((a-.74)/.22,(bar+.02)/.055)*smooth(-.25,.2,z)+.20*bump((a-.66)/.27,(bar+.33)/.07);
    l+=.12*bump((a-.70)/.22,(bar+.16)/.055);
    l+=.10*noise(x*8+31,y*13,z*8)*front;
    if(x>.05&&y<-.38)l+=.07*bump((x-.18)/.14,(y+.50)/.1);
  }else{
    l-=.05*smooth(-1.2,-2.2,z)+.05*sin(y*9+2*noise(x*2,y*2,z*2))*smooth(.7,1.0,a)*smooth(.1,-.4,z);
    l-=.15*smooth(.1,.95,sin(25*(y*.85+z*.55)+2.4*noise(x*3,y*3,z*3)))*bump((a-.80)/.28,(y+1.36)/.27,(z-.05)/.36);
    // Broad, barely-there bands over the flanks and finer bars on the forelegs.
    l-=.085*smooth(-.2,.9,sin(7.5*y+4.5*z+2.2*noise(x*1.6,y*1.6,z*1.6)))*smooth(.35,.8,a)*smooth(.3,-.3,z);
    if(w.leg)l-=.10*smooth(-.1,.9,sin(y*21+x*3+1.5*noise(x*5,y*3,z*5)));
    if(w.tail)l-=.05*sin(x*9+z*9);
  }
  if(w.ear)l*=.95;
  // His face is a cooler grey than the brown-lilac of his back.
  const back=w.head?smooth(.30,-.55,z):1;
  let c=[.501,.489,.485].map((v,i)=>v*mix(1,[.98,.949,.938][i],back)*l*(1+[.006,0,-.010][i]*noise(x*3,y*3+20,z*3)));
  const paint=(t,k)=>{c=c.map((v,i)=>mix(v,k[i],t))};
  // A scuffed smudge in the crease of his throat.
  if(!w.head&&z>.2)white-=.16*bump((x+.20)/.13,(y+1.17)/.05);
  if(w.head&&z>.4){
    // Tear marks below each inner corner, darker on his right.
    const fleck=.676+.69*noise(x*38,y*38,z*38);
    const tear=(x<0?bump((a-.226)/.032,(y+.140)/.027)+.8*bump((a-.268)/.030,(y+.172)/.022):bump((a-.222)/.028,(y+.150)/.042))
      +.45*bump((a-.214)/.022,(y+.075)/.045);
    paint(clamp(tear*fleck*1.35-.12),[.07,.055,.05]);
    // Rows of dark whisker roots on the grey pad.
    if(x>0)for(let r=0;r<4;r++)for(let i=0;i<5;i++){
      const u=.135+i*.052+r*.012,v=-.470-r*.040-i*.014;
      paint(.6*bump((x-u)/.014,(y-v)/.011),[.17,.145,.135]);
    }
  }
  return [white,c];
}
// Bare skin: nose leather, lid rims, lips, the bowl of the ear.
function skin(p,n,w){
  const [x,y,z]=p,a=abs(x);
  let bare=0,c=[.5,.4,.4],kind=0;
  if(w.head&&z>.5){
    const [h,k,f]=eyeLocal(x,y,z),ball=hypot(h,k,f);
    const o=opening(h,k);
    if(f>0&&ball<eye.r+.075){
      const t=smooth(.017,.006,o);if(t>bare){bare=t;kind=2;c=[.33,.265,.262]}
    }
    // leather: a broad bar over a narrowing column
    const top=-.330-.010*bump(x/.05)+.012*smooth(.07,.13,a),wing=y>-.435?.131-.55*max(0,-.405-y)-.3*max(0,y+.355):.058-.55*max(0,-.452-y);
    const leather=min(top-y,wing-a,y+.525)/.010;
    if(z>.80&&leather>-1){
      const t=smooth(-.6,.6,leather);
      if(t>bare){bare=t;kind=1;
        const pit=smooth(.014,-.004,nostril(x,y,z+.055));
        c=[.435,.352,.34].map((v,i)=>mix(v*(1+.05*noise(x*90,y*90,z*90)+.09*bump((y+.36)/.02)),[.09,.055,.055][i],pit));
        const seam=bump(x/.006)*smooth(-.41,-.44,y);c=c.map(v=>v*(1-.45*seam));
      }
    }
    if(z>.7){
      const lip=bump((y-lipY(a)+.004)/mix(.017,.010,smooth(.02,.12,a)))*smooth(.20,.09,a)+bump(x/.012,(y+.555)/.035)*.9;
      if(lip>.25&&lip>bare){bare=min(1,lip*1.3);kind=3;const cut=bump((y-lipY(a))/.009);c=[mix(.78,.42,cut),mix(.67,.32,cut),mix(.65,.31,cut)]}
    }
  }
  if(w.ear){
    const [e,b,g]=earLocal(x,y,z),front=g-earSheet(e,b),edge=tri2(e,b);
    if(front>0&&dot(n,[earN[0]*Math.sign(x),earN[1],earN[2]])>.1){
      const t=smooth(-.015,-.055,edge);
      if(t>0){bare=t;kind=4;const deep=smooth(.30,.02,b);
        c=[mix(.55,.36,deep),mix(.485,.295,deep),mix(.475,.29,deep)]}
    }
  }
  return [bare,c,kind];
}
// Comb direction and coat length.
function groom(p,n,w,bare){
  const [x,y,z]=p,a=abs(x),s=Math.sign(x)||1;let d,len;
  if(w.ear){
    const up=[earB[0]*s,earB[1],earB[2]],out=[earA[0]*s,earA[1],earA[2]],[e,b]=earLocal(x,y,z);
    if(bare[2]===4){d=[0,1,2].map(i=>out[i]*1.1+up[i]*.7);len=.04+.25*bump((e-.10-b*.42)/.085,(b-.24)/.21)}
    else{d=up;len=.034}
  }else if(w.head){
    d=unit([x*1.15,y+.33,(z-.98)*.8]);
    const back=smooth(.35,-.4,z);
    d=[mix(d[0],x*.3,back),mix(d[1],-.55,back),mix(d[2],-.8,back)];
    if(y<-.45&&z>.5){const t=smooth(-.45,-.62,y);d=[mix(d[0],x*1.6,t),mix(d[1],-.9,t),mix(d[2],-.2,t)]}
    if(z>.3&&y>-.1)d[1]+=.35*bump(x/.35);
    // Muzzle velvet through to a plush cheek.
    const nose=hypot(x*.9,y+.38,(z-.98));
    len=mix(.030,.105,smooth(.12,.62,nose))+.050*smooth(.45,.85,a)*smooth(.15,-.25,y);
    if(z>.45){const [h,k]=eyeLocal(x,y,z);len*=mix(.30,1,smooth(.02,.15,opening(h,k)))}
    if(z>.55)len*=1-.72*bump((y-lipY(a))/.045)*smooth(.34,.2,a);
    if(y<-.68&&z>.4)len+=.03;
    len+=.026*bump((a-.29)/.085,(y-.70)/.10,(z+.02)/.20);      // tufts beside the ears
  }else if(w.tail){
    let best=9,dir=[0,0,1];
    for(let i=0;i<tail.length-1;i++){const t=limb(x,y,z,tail[i],tail[i+1],.18,.18);if(t<best){best=t;dir=unit(sub(tail[i+1],tail[i]))}}
    d=dir;len=.122;
  }else{
    d=[x*.22,-1,-.12];len=.15;
    if(w.leg){d=[0,-1,.10];len=mix(.055,.11,smooth(-2.9,-2.1,y));if(y<-3.0){d=[0,-.45,1];len=.045}}
    else if(w.foot&&y<-2.9){d=[0,-.3,1];len=.05}
    else{
      if(z>.1)len=.138+.025*noise(x*4,y*5,z*5);                                          // bib
      const rear=smooth(-.2,-1.1,z);d=[x*mix(.22,.5,rear),-1,mix(-.05,-.35,rear)];
      if(a>.75&&y<-2)d=[s*.15,-.75,-.65];
      if(z>.25&&y>-2.4){
        const curl=.29*noise(x*3,y*4,z*4);
        d=[.68*x+curl,-.9,.22*cos(y*11)];
      }
    }
  }
  d[0]+=.16*noise(x*5,y*5,z*5);d[1]+=.16*noise(x*5+40,y*5,z*5);d[2]+=.16*noise(x*5,y*5+70,z*5);
  const k=dot(d,n);d=unit([d[0]-n[0]*k,d[1]-n[1]*k,d[2]-n[2]*k]);
  return [d,len];
}

const stride=28,range=3.6;
const b8=v=>clamp(round(v*255),0,255),i8=v=>clamp(round(v*127),-127,127);
function paintVertex(out,o,p){
  const n=grad(...p,.006),w=part(p),bare=skin(p,n,w),[white,c]=markings(p,n,w),[d,len]=groom(p,n,w,bare),v=visibility(p,n);
  // Lengthen the forearms below the shoulders without stretching his feet.
  const drop=.175*smooth(-1.45,-2.95,p[1]);
  for(let a=0;a<3;a++)out.setInt16(o+a*2,round((p[a]-(a===1?drop:0))/range*32767),true);
  o+=6;n.forEach(t=>out.setInt8(o++,i8(t)));d.forEach(t=>out.setInt8(o++,i8(t)));
  const rgb=bare[0]>0?c.map((t,k)=>mix(t,bare[1][k],bare[2]===4?1:bare[0])):c;
  rgb.forEach(t=>out.setUint8(o++,b8(t)));
  out.setUint8(o++,b8(.5+white*4));                          // 0.5 is the boundary
  out.setUint8(o++,b8(len/.3));
  out.setUint8(o++,b8(bare[2]===4?bare[0]*.6:bare[0]));       // bald amount
  out.setUint8(o++,bare[2]*50);
  v.forEach(t=>out.setInt8(o++,i8(t/3.7)));
}

// Each slab of the grid, and each run of vertices, is independent.
const jobs={
  grid(j){const F=new Float32Array(workerData.F);let o=j*nz*nx;for(let k=0;k<nz;k++)for(let i=0;i<nx;i++)F[o++]=dist(X[i],Y[j],Z[k])},
  coarse(j){let o=j*gz*gx;for(let k=0;k<gz;k++)for(let i=0;i<gx;i++)G[o++]=dist(ox+i*cs,oy+j*cs,oz+k*cs)},
  paint([from,points]){
    const out=new ArrayBuffer(points.length*stride),view=new DataView(out);
    points.forEach((p,i)=>{
      for(let t=0;t<2;t++){const g=grad(...p),d=clamp(dist(...p),-.01,.01);for(let a=0;a<3;a++)p[a]-=g[a]*d*.8}
      paintVertex(view,i*stride,p);
    });
    return [from,out];
  }
};
if(!isMainThread)parentPort.on('message',([job,arg])=>parentPort.postMessage(jobs[job](arg)));
else (async()=>{
const F=new Float32Array(new SharedArrayBuffer(nx*ny*nz*4)),shared={F:F.buffer,G:new SharedArrayBuffer(gx*gy*gz*4)};
const pool=Array.from({length:os.availableParallelism()},()=>new Worker(__filename,{argv:process.argv.slice(2),workerData:shared}));
const run=(job,args)=>{let next=0;const results=[];return Promise.all(pool.map(w=>new Promise((done,fail)=>{
  const step=()=>next<args.length?w.postMessage([job,args[next++]]):done();
  w.removeAllListeners();w.on('error',fail);w.on('message',r=>{results.push(r);step()});step();
}))).then(()=>results)};
const range0=n=>Array.from({length:n},(_,i)=>i);
await run('grid',range0(ny));await run('coarse',range0(gy));
const at=(i,j,k)=>(j*nz+k)*nx+i;
const cell=new Int32Array(nx*ny*nz).fill(-1);
const P=[],cells=[];
for(let j=0;j<ny-1;j++)for(let k=0;k<nz-1;k++)for(let i=0;i<nx-1;i++){
  let n=0,sx=0,sy=0,sz=0,mask=0;
  for(let c=0;c<8;c++)if(F[at(i+(c&1),j+(c>>1&1),k+(c>>2))]<0)mask|=1<<c;
  if(!mask||mask===255)continue;
  for(let c=0;c<8;c++)for(let b=1;b<8;b<<=1){
    if(c&b)continue;const e=c|b;
    if((mask>>c&1)===(mask>>e&1))continue;
    const f=F[at(i+(c&1),j+(c>>1&1),k+(c>>2))],g=F[at(i+(e&1),j+(e>>1&1),k+(e>>2))],t=f/(f-g);
    sx+=mix(X[i+(c&1)],X[i+(e&1)],t);sy+=mix(Y[j+(c>>1&1)],Y[j+(e>>1&1)],t);sz+=mix(Z[k+(c>>2)],Z[k+(e>>2)],t);n++;
  }
  let p=[sx/n,sy/n,sz/n];
  cell[at(i,j,k)]=P.length;P.push(p);cells.push([i,j,k]);
}
let I=[];const edges=new Set();
function quad(a,b,c,d,flip){
  if(min(a,b,c,d)<0)return;
  if(flip)[b,d]=[d,b];
  I.push(a,b,c,a,c,d);
}
for(let j=1;j<ny-1;j++)for(let k=1;k<nz-1;k++)for(let i=1;i<nx-1;i++){
  const s=F[at(i,j,k)]<0;
  if(s!==F[at(i+1,j,k)]<0)quad(cell[at(i,j-1,k-1)],cell[at(i,j,k-1)],cell[at(i,j,k)],cell[at(i,j-1,k)],!s);
  if(s!==F[at(i,j+1,k)]<0)quad(cell[at(i-1,j,k-1)],cell[at(i-1,j,k)],cell[at(i,j,k)],cell[at(i,j,k-1)],!s);
  if(s!==F[at(i,j,k+1)]<0)quad(cell[at(i-1,j-1,k)],cell[at(i,j-1,k)],cell[at(i,j,k)],cell[at(i-1,j,k)],!s);
}
// Drop sealed pockets behind the eyes: keep the largest shell.
{
  const root=P.map((_,i)=>i),find=i=>{while(root[i]!==i)i=root[i]=root[root[i]];return i};
  for(let i=0;i<I.length;i+=3){root[find(I[i+1])]=find(I[i]);root[find(I[i+2])]=find(I[i])}
  const size=new Map();P.forEach((_,i)=>{const r=find(i);size.set(r,(size.get(r)||0)+1)});
  const keep=[...size].sort((a,b)=>b[1]-a[1])[0][0],map=new Int32Array(P.length).fill(-1);
  const P2=[],C2=[];P.forEach((p,i)=>{if(find(i)===keep){map[i]=P2.length;P2.push(p);C2.push(cells[i])}});
  I=I.filter((v,i)=>map[I[i-i%3]]>=0).map(v=>map[v]);
  console.log('shells',size.size,'kept',P2.length,'of',P.length);
  P.length=0;for(const p of P2)P.push(p);cells.length=0;for(const c of C2)cells.push(c);
}
// Contour lines on every fourth slice.
const lines=[],seen=new Set(),slopes=[],slope=i=>slopes[i]||=grad(...P[i]);
for(let t=0;t<I.length;t+=3)for(let e=0;e<3;e++){
  const a=I[t+e],b=I[t+(e+1)%3],p=cells[a],r=cells[b],same=[0,1,2].filter(i=>p[i]===r[i]);
  if(same.length!==2||!same.some(i=>p[i]%4===0&&abs(slope(a)[i])<.72))continue;
  const key=min(a,b)*P.length+max(a,b);if(!seen.has(key)){seen.add(key);lines.push(a,b)}
}

const N=P.length,batches=[];
for(let i=0;i<N;i+=500)batches.push([i,P.slice(i,i+500)]);
const out=Buffer.alloc(N*stride);
for(const [from,b] of await run('paint',batches))out.set(new Uint8Array(b),from*stride);
pool.forEach(w=>w.terminate());
const head=new Uint32Array([0x48534f59,N,I.length,lines.length]);
const file=path.join(__dirname,mobileHead?'../yoshi/head.bin':'../yoshi/yoshi.bin');
fs.writeFileSync(file,Buffer.concat([Buffer.from(head.buffer),out,Buffer.from(new Uint32Array(I).buffer),Buffer.from(new Uint32Array(lines).buffer)]));
console.log(N,'vertices',I.length/3,'triangles',lines.length/2,'lines',(fs.statSync(file).size/1e6).toFixed(2)+' MB');
})();
