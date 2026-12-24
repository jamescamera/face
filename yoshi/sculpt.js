// Yoshi Babaganoush. Right-handed, Y up. One unit is the cheek radius.
const {sin,cos,sqrt,abs,exp,pow,PI,min,max,hypot}=Math, tau=2*PI;
const clamp=t=>max(0,min(1,t));
function smooth(a,b,t){ t=clamp((t-a)/(b-a));return t*t*(3-2*t) }
const gauss=(x,y)=>exp(-x*x-y*y);
const unit=([x,y,z])=>{let l=hypot(x,y,z)||1;return [x/l,y/l,z/l]};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const offset=(p,n,d)=>p.map((x,i)=>x+d*n[i]);
const eyeX=.373,eyeY=.06;
function socket(x,y){
  let h=(abs(x)-eyeX)/.157,k=(y-eyeY-h*.022)/.131;
  return [h,k,hypot(h,k*(1+.18*h*h))];
}
function width(y){return pow(max(0,1-pow(abs(y/.897),2.32)),.46)}
function relief(x,y){
  let a=abs(x), [h,k,r]=socket(x,y);
  let cheek=.117*gauss((a-.565)/.32,(y+.19)/.34);
  let muzzle=.304*gauss((a-.182)/.235,(y+.439)/.234)
    +.085*gauss(x/.34,(y+.377)/.3)-.029*gauss(x/.025,(y+.483)/.1);
  let chin=.276*gauss(x/.35,(y+.673)/.171);
  let bridge=.132*gauss(x/.157,(y+.223)/.229)+.055*gauss(x/.12,y/.34);
  let orbit=-.053*exp(-r*r*.6)+.036*exp(-(((r-1.11)/.34)**2))
    +.052*gauss((a-.36)/.3,(y-.248)/.144);
  let lip=-.043*gauss((a-.14)/.19,(y+.533+.08*sin(a*6.4))/.026);
  return cheek+muzzle+chin+bridge+orbit+lip;
}
function depth(x,y){
  let w=width(y),cosine=sqrt(max(0,1-(x/(w||1))**2));
  return .846*w*cosine+smooth(0,.52,cosine)*relief(x,y);
}
function head(u,v){
  let a=(u-.5)*2,lon=a*(1.74+1.401592653589793*a*a);
  let y=.897*sin((v-.5)*PI),w=width(y),x=w*sin(lon),c=cos(lon);
  return [x,y,w*c*(c<0?.95:.846)+smooth(0,.52,c)*relief(x,y)];
}
function ear(u,v,s){
  let t=1-(1-v)**1.6,b=tau*u,c=cos(b),sn=sin(b);
  let radius=(1-.355*t)*pow(1-t*t,.42);
  let x=.518+.275*t+.359*radius*sn;
  let y=.272+.816*t+.089*radius*sn;
  let z=.165+.007*t+radius*(.37*c-.149*sn)
    -.191*radius*smooth(.06,.68,c)*sin(PI*t)**.54+.05*gauss((sn+.72)/.18,(t-.44)/.28)*max(0,c);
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
      let r=1.09*v,h=r*cos(tau*u),k=r*sin(tau*u)/(1+.18*h*h);
      let x=s*(eyeX+.157*h),y=eyeY+.131*k+.022*h;
      let z=depth(x,y)+.119*(1-r*r)+.003;
      let iris=hypot(h+.015,k*.86+.015);
      let theta=Math.atan2(k,h);
      let f=.089*sin(theta*53+iris*3)+.052*sin(theta*137-iris*6)+.14*jitter();
      let ring=gauss((iris-.44)/.28,0);
      let c=[.82-.21*ring+f,.572+.015*ring+f,.271+.053*ring+f*.79];
      let p=smooth(.99,1.08,hypot((h+.02)/.407,(k-.01)/.644));
      let w=smooth(.78,1.0,r),shade=1-.5*smooth(.0,.93,k);
      c=c.map((a,i)=>((1-p)*[.035,.051,.069][i]+p*a*shade)*(1-w)+w*[.135,.069,.061][i]);
      return [[x,y,z],[h,k],c];
    },s>0);
  }
  let nose=part('Rose leather',3);
  grid(nose,120,64,(u,v)=>{
    let h=2*u-1,a=abs(h),x=.142*h;
    let top=-.302-.074*h*h,base=-.452+.068*smooth(0,.59,a)-.012*a;
    let y=base+(top-base)*v;
    let pit=gauss((a-.493)/.183,(y+.378-.029*(a-.5))/.021);
    let z=depth(x,y)+.102*sqrt(max(0,1-h*h))*sin(PI*v)**.37-.029*pit-.008;
    let light=.79+.26*v+.1*jitter()-.17*gauss(a/.053,(y+.437)/.042)-.72*pit;
    return [[x,y,z],undefined,[.476*light,.304*light,.299*light]];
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
      whisker(s,.207+.114*rand(),-.36-.181*h+.034*jitter(),.81+rand()*.65-.23*h,
        .12-.62*h+.23*jitter(),-.19-.5*rand(),.22+rand()*.38,.00152+rand()*.0015);
    }
    for(let i=0;i<5;i++)whisker(s,.266+rand()*.19,.237+rand()*.08,.14+rand()*.42,.4+rand()*.42,-.19,.25,.00195);
  }
  for(let m of parts){
    m.V=new Float32Array(m.V);m.I=new Uint32Array(m.I);normals(m);
  }
  // Sample the surface by area. Each strand tapers and leans away from the muzzle.
  let fur=part('Short double coat',5),limit=201000;
  let V=fur.V=new Float32Array(limit*stride*3),count=0;
  function groom({V:A,I},pinna){
    for(let i=0;i<I.length;i+=3){
      let a=I[i]*stride,b=I[i+1]*stride,c=I[i+2]*stride;
      let ax=A[b]-A[a],ay=A[b+1]-A[a+1],az=A[b+2]-A[a+2];
      let bx=A[c]-A[a],by=A[c+1]-A[a+1],bz=A[c+2]-A[a+2];
      let area=.5*hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx);
      let n=Math.floor(rand()+area*(pinna?10700:A[a+2]>.38?21700:6350));
      for(let j=0;j<n&&count<limit;j++){
        let f=rand(),g=rand();if(f+g>1){f=1-f;g=1-g}
        let h=1-f-g;
        let x=A[a]+ax*f+bx*g,y=A[a+1]+ay*f+by*g,z=A[a+2]+az*f+bz*g;
        let mix=k=>A[a+k]*h+A[b+k]*f+A[c+k]*g;
        let nx=mix(3),ny=mix(4),nz=mix(5),u=mix(6),v=mix(7);
        let short=1,k=abs(x),direction=1;
        let tufts=pinna&&z>.095&&k>.54&&k<.844&&y>.683&&y<.985&&rand()<.31;
        if(!pinna&&z>.38){
          let d=socket(x,y)[2]; if(d<1.005)continue;
          short=.4+.6*smooth(1,1.7,d);
          if(k<.165&&y<-.26&&y>-.5)short*=.19;
          short*=1-.44*gauss(x/.48,(y+.444)/.22);
          direction=smooth(-.32,.42,y);
        }
        let length=short*(.018+.047*rand()**2)*(pinna?.65:1),spread=.0013+.0013*rand();
        let dx=pinna?-.25*Math.sign(x):x*1.53,dy=pinna?.94:y*.86+direction*.46,dz=-.63;
        if(!pinna&&z<.38)dy-=.76;
        if(tufts){dx=Math.sign(x)*1.46;dy=-.64+jitter();dz=.74;length*=1.83;}
        dx+=.56*jitter()+.11*sin(y*66+x*19);dy+=.51*jitter()+.076*sin(72*x-15*y);dz+=.55*jitter();
        let w=dx*nx+dy*ny+dz*nz-(.3+.74*rand());
        dx-=nx*w;dy-=ny*w;dz-=nz*w;
        let q=length/(hypot(dx,dy,dz)||1);dx*=q;dy*=q;dz*=q;
        let angle=tau*rand(),rx=cos(angle)*spread,ry=sin(angle)*spread,rz=spread*1.6*jitter();
        let tint=tufts?1.59:.973+.334*jitter();
        for(let l=-1;l<=1;l++){
          let o=(count*3+l+1)*stride;
          V[o]=x+(l?rx*l:dx);V[o+1]=y+(l?ry*l:dy);V[o+2]=z+(l?rz*l:dz);
          V[o+3]=nx;V[o+4]=ny;V[o+5]=nz;V[o+6]=u;V[o+7]=v;
          V[o+8]=V[o+9]=V[o+10]=tint*(l?.91:1.28);
        }count++;
      }
    }
  }
  groom(skull,false);groom(ears,true);
  fur.V=V.subarray(0,count*stride*3);fur.I=null;
  return parts;
}
