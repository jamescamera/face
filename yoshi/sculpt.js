// Yoshi Babaganoush. Right-handed, Y up. Measurements are relative to the skull.
const {sin,cos,sqrt,abs,exp,pow,PI,min,max,hypot}=Math, tau=2*PI;
const clamp=t=>max(0,min(1,t));
function smooth(a,b,t){ t=clamp((t-a)/(b-a));return t*t*(3-2*t) }
const gauss=(x,y)=>exp(-x*x-y*y);
const unit=([x,y,z])=>{let l=hypot(x,y,z)||1;return [x/l,y/l,z/l]};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const offset=(p,n,d)=>p.map((x,i)=>x+d*n[i]);
// The broadest section passes below the eyes. Depth is independent of
// the width so the jowls can widen without lengthening the nose.
const eyeX=.401,eyeY=.114,eyeW=.168,eyeH=.148,tilt=.023;
function socket(x,y){
  let h=(abs(x)-eyeX)/eyeW,k=(y-eyeY-h*tilt)/eyeH;
  return [h,k,hypot(h,k*(1+.19*h*h))];
}
const radiusY=.909;
function width(y){
  const t=y/radiusY;
  return pow(max(0,1-pow(abs(t),t>0?2.29:3.024)),.466)*
    (1.024+.103*gauss((y+.298)/.509,0)-.067*smooth(.005,.68,y));
}
function sagittal(y,front=true){
  const t=y/radiusY;
  return (front?.865:.918)*pow(max(0,1-pow(abs(t),t>0?2.38:3.72)),.466);
}
function lipLine(a){return -.447-.077*sin(min(PI,a*6.98))}
function relief(x,y){
  const a=abs(x), [h,k,r]=socket(x,y);
  const cheek=.203*gauss((a-.592)/.37,(y+.257)/.345)
    +.093*gauss((a-.495)/.4,(y+.512)/.245);
  const muzzle=.162*gauss((a-.164)/.169,(y+.375)/.15)
    +.068*gauss(x/.368,(y+.32)/.23)-.016*gauss(x/.019,(y+.394)/.051);
  const chin=.196*gauss(x/.365,(y+.603)/.174)+.078*gauss(x/.607,(y+.671)/.217);
  const bridge=.081*gauss(x/.164,(y+.171)/.169)+.043*gauss(x/.108,y/.363);
  const orbit=-.055*exp(-r*r*.84)+.028*gauss((r-1.12)/.249,0)
    +.071*gauss((a-.363)/.34,(y-.316)/.156);
  const lip=-.032*gauss((a-.151)/.176,(y-lipLine(a))/.026);
  return cheek+muzzle+chin+bridge+orbit+lip;
}
function surface(x,y,c){
  if(c<0)return sagittal(y,false)*c;
  return sagittal(y)*c+smooth(0,.625,c)*relief(x,y);
}
function depth(x,y){
  return surface(x,y,sqrt(max(0,1-(x/(width(y)||1))**2)));
}
function head(u,v){
  const a=(u-.5)*2,lon=a*(1.74+1.401592653589793*a*a);
  const y=radiusY*sin((v-.5)*PI),x=width(y)*sin(lon);
  return [x,y,surface(x,y,cos(lon))];
}
function ear(u,v,s){
  const t=1-(1-v)**1.55,b=tau*u,c=cos(b),sn=sin(b);
  const radius=(1-.372*t)*pow(1-t*t,.432);
  const x=.54+.318*t+.367*radius*sn-.093*(1-smooth(.09,.415,t));
  const y=.195+(.993+.016*s)*t+.081*radius*sn;
  const bowl=smooth(.15,.826,c)*sin(PI*t)**.66;
  const z=.127+.053*t+radius*(.336*c-.134*sn-.265*bowl)
    +.051*gauss((sn+.72)/.18,(t-.44)/.28)*max(0,c);
  return [s*x,y,z];
}
const headUV=(u,v)=>[u,.78*v], earUV=(u,v,s)=>[(u+(s>0?1:0))*.5,.782+.217*v];

// Vertex layout: position, smooth normal, UV, sRGB tint. Each part is also a GLB mesh.
const stride=11;
function makePortrait(){
  let seed=2179;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const jitter=()=>rand()-.5;
  let parts=[];
  function part(name,kind=0){
    let m={name,kind,V:[],I:[],lines:[]};parts.push(m);return m;
  }
  function grid(m,W,H,fn,flip=false){
    let start=m.V.length/stride;
    // Keep every fourth grid curve readable on small screens.
    const spacing=m.kind===4?6:4;
    for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
      const index=start+i+j*(W+1);
      if(j%spacing===0 && i<W && m.kind!==4)m.lines.push(index,index+1);
      if(i%spacing===0 && j<H)m.lines.push(index,index+W+1);
    }
    for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
      let [p,uv=[0,0],rgb=[1,1,1],n]=fn(i/W,j/H);
      m.V.push(...p,...(n||[0,0,0]),...uv,...rgb);
      let a=start+i+j*(W+1),b=a+W+1;
      if(j<H&&i<W)m.I.push(...(flip?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]));
    }
  }
  function normals({V,I}){
    for(let i=0;i<I.length;i+=3){
      let a=I[i]*stride,b=I[i+1]*stride,c=I[i+2]*stride;
      let ax=V[b]-V[a],ay=V[b+1]-V[a+1],az=V[b+2]-V[a+2];
      let bx=V[c]-V[a],by=V[c+1]-V[a+1],bz=V[c+2]-V[a+2];
      for(let k=i;k<i+3;k++){
        let o=I[k]*stride;
        V[o+3]+=ay*bz-az*by;V[o+4]+=az*bx-ax*bz;V[o+5]+=ax*by-ay*bx;
      }
    }
    for(let i=3;i<V.length;i+=stride){
      let l=hypot(V[i],V[i+1],V[i+2])||1;
      V[i]/=l;V[i+1]/=l;V[i+2]/=l;
    }
  }
  let skull=part('Cheeks and chin',1);
  grid(skull,320,176,(u,v)=>[head(u,v),headUV(u,v)]);
  let ears=part('Pinnae',1);
  for(let s of [-1,1])grid(ears,112,64,(u,v)=>[ear(u,v,s),earUV(u,v,s)],s<0);
  // Eye rims lie along the curved cheeks. A convex cornea fills each opening.
  for(let s of [-1,1]){
    let eye=part(s<0?'Right eye':'Left eye',2);
    grid(eye,176,56,(u,v)=>{
      let r=1.09*v,h=r*cos(tau*u),k=r*sin(tau*u)/(1+.19*h*h);
      let x=s*(eyeX+eyeW*h),y=eyeY+eyeH*k+tilt*h;
      // Spherical dome merging into an oblique rim at the lid margin.
      const surfaceZ=depth(x,y),blend=smooth(.49,1.015,r);
      const dome=.909-.043*h-.012*k-.059*r*r;
      const seam=surfaceZ+.067*(1-r*r)+.004;
      const z=seam+(max(surfaceZ+.006,dome)-seam)*(1-blend);
      // Bake the neutral amber iris for the GLB. The viewer recomputes gaze and glints.
      const hx=h-.064,ky=k-.031;
      const iris=hypot(hx,ky*.865),theta=Math.atan2(ky,hx);
      const f=.032*sin(theta*83+sin(21*iris+9*theta))+.03*cos(theta*139+iris*6)+.06*jitter();
      const ring=smooth(.386,.827,iris);
      const c=[.501+.212*ring+f,.515+.015*ring+f,.295+.012*ring+f];
      const p=smooth(.954,1.04,hypot(hx*(1+.65*ky*ky)/.374,ky/.631));
      const w=smooth(.718,.941,iris),shade=1-.661*smooth(-.268,.816,k);
      const edge=smooth(.84,1,r),corner=smooth(.84,1.05,iris)*smooth(.35,.91,-h);
      const glow=gauss((s*h+.175)/.213,(k-.322)/.128);
      const rgb=c.map((a,i)=>{
        const dark=[.039,.052,.059][i],rim=[.179,.094,.084][i],duct=[.528,.435,.409][i];
        let value=((1-p)*dark+p*a)*(1-w)+w*rim;
        value=(value*(1-corner)+duct*corner)*shade;
        return value*(1-edge)+edge*rim+[.581,.672,.752][i]*glow;
      });
      return [[x,y,z],[h,k],rgb];
    },s>0);
  }
  let nose=part('Rose leather',3);
  grid(nose,120,64,(u,v)=>{
    const h=2*u-1,a=abs(h),x=.151*h;
    const top=-.189-.073*h*h,base=-.365+.093*smooth(.032,.592,a)-.016*a;
    const y=base+(top-base)*v;
    const pit=gauss((a-.525)/.182,(y+.267-.029*(a-.5))/.02);
    const z=depth(x,y)+.069*sqrt(max(0,1-h*h))*sin(PI*v)**.663-.029*pit-.006;
    const light=.84+.25*v+.142*jitter()-.17*gauss(a/.047,(y+.35)/.057)-.76*pit;
    return [[x,y,z],undefined,[.445*light,.315*light,.334*light]];
  });
  let whiskers=part('Whiskers and guard hairs',4);
  function whisker(s,x,y,dx,dy,dz,bow,r){
    let z=depth(x,y)-.016;
    function path(t){return [s*(x+dx*t),y+dy*t+bow*t*(1-t),z+dz*t+.228*t*(1-t)]}
    grid(whiskers,6,26,(u,t)=>{
      let p=path(t),n=unit(sub(path(t+.001),p)),b=unit(cross(n,[0,0,1])),c=cross(n,b);
      let normal=b.map((a,i)=>a*cos(u*tau)+c[i]*sin(u*tau));
      let l=.68+.29*smooth(0,.35,t);
      return [offset(p,normal,r*(1-.89*t)),undefined,[l,l*.991,l*.935]];
    });
  }
  for(let s of [-1,1]){
    for(let i=0;i<15;i++){
      let h=i/14;
      whisker(s,.184+.17*rand(),-.278-.159*h+.034*jitter(),.84+rand()*.56-.145*h,
        .046-.916*h+.167*jitter(),-.14-.49*rand(),.24+rand()*.39,.00193+rand()*.00147);
    }
    for(let i=0;i<5;i++)whisker(s,.293+rand()*.195,.346+rand()*.08,.14+rand()*.42,.53+rand()*.48,-.205,.23,.00168);
  }
  for(let m of parts){
    m.V=new Float32Array(m.V);m.I=new Uint32Array(m.I);normals(m);
  }
  // Sample the surface by area. Each strand tapers and leans away from the muzzle.
  let fur=part('Short double coat',5),limit=238000;
  let V=fur.V=new Float32Array(limit*stride*3),count=0;
  function groom({V:A,I},pinna){
    for(let i=0;i<I.length;i+=3){
      let a=I[i]*stride,b=I[i+1]*stride,c=I[i+2]*stride;
      let ax=A[b]-A[a],ay=A[b+1]-A[a+1],az=A[b+2]-A[a+2];
      let bx=A[c]-A[a],by=A[c+1]-A[a+1],bz=A[c+2]-A[a+2];
      let area=.5*hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx);
      let n=Math.floor(rand()+area*(pinna?13700:A[a+2]>.36?23700:7550));
      for(let j=0;j<n&&count<limit;j++){
        let f=rand(),g=rand();if(f+g>1){f=1-f;g=1-g}
        let h=1-f-g;
        let x=A[a]+ax*f+bx*g,y=A[a+1]+ay*f+by*g,z=A[a+2]+az*f+bz*g;
        let mix=k=>A[a+k]*h+A[b+k]*f+A[c+k]*g;
        let nx=mix(3),ny=mix(4),nz=mix(5),u=mix(6),v=mix(7);
        let short=1,k=abs(x),direction=1;
        let tufts=pinna&&z>.095&&k>.566&&k<.856&&y>.685&&y<1.097&&rand()<.52;
        if(!pinna&&z>.38){
          let d=socket(x,y)[2]; if(d<1.005)continue;
          short=.4+.6*smooth(1,1.7,d);
          if(k<.168&&y<-.166&&y>-.397)short*=.19;
          short*=1-.44*gauss(x/.48,(y+.346)/.2);
          direction=smooth(-.32,.42,y);
        }
        let length=short*(.018+.056*rand()**2)*(pinna?.65:1),spread=.00116+.00124*rand();
        let dx=pinna?-.25*Math.sign(x):x*1.59,dy=pinna?.94:y*.8+direction*.42,dz=-.63;
        if(!pinna&&z>.38){
          const pad=gauss((k-.35)/.35,(y+.345)/.18);
          dy+=pad*.288-.46*gauss((k-.113)/.14,(y+.58)/.144);
          dx+=Math.sign(x)*pad*.648;
        }
        if(!pinna){
          const jowl=smooth(.41,.78,k)*gauss((y+.23)/.44,0);
          length*=1+.34*jowl;
          dy+=.46*jowl;
          dy-=.76*smooth(.51,.04,z);
        }
        if(tufts){dx=Math.sign(x)*1.46;dy=.66+.65*jitter();dz=.56;length*=1.73;}
        dx+=.56*jitter()+.11*sin(y*66+x*19);dy+=.51*jitter()+.076*sin(72*x-15*y);dz+= .55*jitter();
        let w=dx*nx+dy*ny+dz*nz-(.3+.74*rand());
        dx-=nx*w;dy-=ny*w;dz-=nz*w;
        let q=length/(hypot(dx,dy,dz)||1);dx*=q;dy*=q;dz*=q;
        let angle=tau*rand(),rx=cos(angle)*spread,ry=sin(angle)*spread,rz=spread*1.6*jitter();
        let tint=tufts?1.59:.98+.333*jitter();
        for(let l=-1;l<=1;l++){
          let o=(count*3+l+1)*stride;
          V[o]=x+(l?rx*l:dx);V[o+1]=y+(l?ry*l:dy);V[o+2]=z+(l?rz*l:dz);
          V[o+3]=nx;V[o+4]=ny;V[o+5]=nz;V[o+6]=u;V[o+7]=v;
          V[o+8]=V[o+9]=V[o+10]=tint*(l?.925:1.21);
        }count++;
      }
    }
  }
  groom(skull,false);groom(ears,true);
  fur.V=V.subarray(0,count*stride*3);fur.I=null;
  return parts;
}
