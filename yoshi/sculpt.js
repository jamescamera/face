// Yoshi Babaganoush. Right-handed, Y up, +X is his left. One unit is half his head's width.
// yoshi.bin holds the sculpt from tools/build_yoshi.cjs. Hair, eyes and whiskers grow here.
const {sin,cos,sqrt,abs,exp,pow,PI,min,max,hypot}=Math, tau=2*PI;
const clamp=t=>max(0,min(1,t));
function smooth(a,b,t){ t=clamp((t-a)/(b-a));return t*t*(3-2*t) }
const mix=(a,b,t)=>a+(b-a)*t;
const unit=([x,y,z])=>{let l=hypot(x,y,z)||1;return [x/l,y/l,z/l]};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const RANGE=3.6, STRIDE=28, HAIR=32;
const EYE={x:.366,y:0,z:.553,r:.215,yaw:.17};
const WHITE=[.936,.925,.918];

function makePortrait(buffer){
  const [magic,N,ni,nl]=new Uint32Array(buffer,0,4);
  if(magic!==0x48534f59)throw Error('The sculpt could not be read. Please reload.');
  const data=new Uint8Array(buffer,16,N*STRIDE),view=new DataView(buffer,16,N*STRIDE);
  const I=new Uint32Array(buffer,16+N*STRIDE,ni),lines=new Uint32Array(buffer,16+N*STRIDE+ni*4,nl);
  let seed=2179;
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const jitter=()=>rand()-.5;
  const pos=new Float32Array(3*N);
  for(let i=0;i<N;i++)for(let k=0;k<3;k++)pos[3*i+k]=view.getInt16(i*STRIDE+k*2,true)/32767*RANGE;
  const s8=new Int8Array(buffer,16,N*STRIDE);

  // Hairs are placed by area, then shuffled, so any prefix of the list is an even coat.
  const spots=[];
  for(let i=0;i<ni;i+=3){
    const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3;
    const ax=pos[b]-pos[a],ay=pos[b+1]-pos[a+1],az=pos[b+2]-pos[a+2];
    const bx=pos[c]-pos[a],by=pos[c+1]-pos[a+1],bz=pos[c+2]-pos[a+2];
    const area=.5*hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx),y=pos[a+1],z=pos[a+2];
    const thick=y>-.92?(z>.15?36000:20000):y<-2.45&&z>.05?17000:z>.1?13500:11500;
    for(let n=Math.floor(rand()+area*thick);n>0;n--)spots.push(i);
  }
  for(let i=spots.length-1;i>0;i--){const j=Math.floor(rand()*(i+1)),t=spots[i];spots[i]=spots[j];spots[j]=t}
  const hair=new ArrayBuffer(spots.length*HAIR),H=new DataView(hair);let count=0;
  const v=new Float64Array(STRIDE),at=[0,0,0],n=[0,0,0],d=[0,0,0];
  for(const i of spots){
    let f=rand(),g=rand();if(f+g>1){f=1-f;g=1-g}
    const h=1-f-g,ia=I[i],ib=I[i+1],ic=I[i+2],a=ia*STRIDE,b=ib*STRIDE,c=ic*STRIDE;
    for(let k=6;k<12;k++)v[k]=s8[a+k]*h+s8[b+k]*f+s8[c+k]*g;
    for(let k=12;k<18;k++)v[k]=data[a+k]*h+data[b+k]*f+data[c+k]*g;
    if(rand()*255<v[17])continue;                         // bare skin
    for(let k=19;k<28;k++)v[k]=s8[a+k]*h+s8[b+k]*f+s8[c+k]*g;
    for(let k=0;k<3;k++){at[k]=pos[3*ia+k]*h+pos[3*ib+k]*f+pos[3*ic+k]*g;n[k]=v[6+k]/127;d[k]=v[9+k]/127}
    const [x,y,z]=at,region=data[a+18]/50|0,inner=region===4;
    // Locks lean together at two scales, with loose hairs between them.
    const wave=sin(x*31+sin(y*23+z*9)*1.3)*.5+sin(y*41+x*13+z*27)*.5;
    const fine=sin(x*83+y*37)*sin(y*71-z*59+x*11);
    let dx=d[0]+n[2]*wave*.13+.262*jitter(),dy=d[1]+fine*.16+.262*jitter(),dz=d[2]-n[0]*wave*.13+.262*jitter();
    const long=v[16]/255*.3,loose=rand();
    // Long coat parts into broader tufts.
    const tuft=sin(x*9+sin(y*7+2)*1.7)*sin(y*8.5+z*6+sin(x*6)*1.4),plush=long>.13?1:long/.13*.5;
    dx+=.217*plush*tuft*n[2];dz-=.217*plush*tuft*n[0];
    let length=long*(.68+.38*rand()+.13*wave+.10*fine+.12*plush*tuft)*(loose>.985?1.2:1);
    let lift=inner?.55+.5*rand():.315+.27*rand()+.077*wave+.045*tuft;
    if(inner){dx=d[0]+.33*jitter();dy=d[1]+.37*jitter();dz=d[2]+.24*jitter()}
    const l=hypot(dx,dy,dz)||1;dx=dx/l+n[0]*lift;dy=dy/l+n[1]*lift;dz=dz/l+n[2]*lift;
    const m=hypot(dx,dy,dz);dx/=m;dy/=m;dz/=m;
    // A hair is grey or white; only the boundary is ragged.
    const edge=(v[15]/255-.5)/4+.038*jitter()+.016*wave+.009*fine,white=smooth(-.012,.012,edge);
    const tone=.866+.276*rand()+.043*wave+.058*fine+.044*tuft+(rand()<.073?-.19:0);
    let width=clamp(.00165+long*.0122)*(.75+.6*rand()),pale=white;
    if(inner){pale=clamp((long-.05)/.05)*(.29+.67*rand());width=.0016+.004*long;if(long<.06&&rand()<.35)continue}
    const o=count++*HAIR;
    for(let k=0;k<3;k++)H.setInt16(o+2*k,(at[k]-n[k]*.006)/RANGE*32767,true);
    H.setInt16(o+6,(width/.02)*32767,true);
    for(let k=0;k<3;k++)H.setInt8(o+8+k,n[k]*127);
    H.setInt8(o+11,min(127,length/.4*127));
    H.setInt8(o+12,dx*127);H.setInt8(o+13,dy*127);H.setInt8(o+14,dz*127);H.setInt8(o+15,254*jitter());
    for(let k=0;k<3;k++){
      const grey=v[12+k]*(inner?1.15:1)*tone,bright=WHITE[k]*255*(.759+.217*tone+.034*wave+.047*plush*tuft);
      H.setUint8(o+16+k,min(255,mix(grey,bright,pale)));
    }
    H.setUint8(o+19,pale*255);
    for(let k=0;k<9;k++)H.setInt8(o+20+k,max(-127,min(127,v[19+k]*(inner?1.5:1))));
  }

  const solid=(name,kind)=>({name,kind,V:[],I:[]});       // position, normal, colour
  function grid(m,W,H,fn,flip){
    const start=m.V.length/9;
    for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
      m.V.push(...fn(i/W,j/H));
      const a=start+i+j*(W+1),b=a+W+1;
      if(j<H&&i<W)m.I.push(...(flip?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]));
    }
  }
  const eyes=[-1,1].map(s=>{
    const m=solid(s<0?'Right eye':'Left eye',2),cy=cos(EYE.yaw),sy=sin(EYE.yaw);
    grid(m,72,36,(u,t)=>{
      const a=1.35*t,h=sin(a)*cos(tau*u),k=sin(a)*sin(tau*u),f=cos(a);
      const nx=s*(h*cy+f*sy),nz=f*cy-h*sy,r=EYE.r;
      // Neutral iris for the GLB. The viewer shades the eye itself.
      const e=hypot(h+.15,k)/.66,p=hypot((h+.15)/.27,k/.40),w=smooth(.93,1.05,e),q=smooth(.95,1.05,p),g=smooth(.4,.9,e);
      const rgb=[[.66,.84,.33],[.59,.60,.25],[.27,.31,.21]].map(([inner,outer,rim],i)=>
        (mix(mix(.03,mix(inner,outer,g),q),i===0?.20:.15,w))*(1-.45*smooth(.25,.62,k)));
      return [s*EYE.x+nx*r,EYE.y+k*r,EYE.z+nz*r,nx,k,nz,...rgb];
    },s<0);
    return m;
  });
  const whiskers=solid('Whiskers',4);
  // Keep tubes in the GLB, but also give the live renderer the centre
  // curves so it can filter strands narrower than a screen pixel.
  const curves=solid('Whisker curves',4);
  function whisker(root,dir,length,sag,r){
    const path=t=>root.map((p,i)=>p+dir[i]*length*t+sag[i]*t*t);
    grid(curves,1,30,(u,t)=>{
      const p=path(t),q=path(t+.001);
      return [...p,...unit(q.map((x,i)=>x-p[i])),r*(1-.88*pow(t,1.3)),2*u-1,t];
    });
    grid(whiskers,5,22,(u,t)=>{
      const p=path(t),q=path(t+.001),n=unit(q.map((x,i)=>x-p[i]));
      const b=unit(cross(n,[0,0,1])),c=cross(n,b),a=u*tau,k=b.map((x,i)=>x*cos(a)+c[i]*sin(a));
      const w=r*(1-.88*pow(t,1.3)),l=.90+.08*t;
      return [...p.map((x,i)=>x+k[i]*w),...k,l,l*.99,l*.97];
    });
  }
  for(const s of [-1,1]){
    // Four rows on each pad: the top row lifts, the lowest hang forward.
    for(let row=0;row<4;row++)for(let i=0;i<(row===1||row===2?5:4);i++){
      const x=.155+i*.050+row*.012,y=-.470-row*.040-i*.012,z=.89-.19*x*x-.027*row-.4*max(0,x-.22);
      const down=.165-.208*row-.066*i+.15*jitter(),length=(row===3?.62:.98)+.30*rand()-(i===0?.18:0);
      whisker([s*x,y,z],unit([s*(.86-.05*row),down,.48-.086*i]),length,
        [s*(.02+.08*rand()),-.24-.26*rand()-.085*row,-.34-.22*rand()],.00225+.00096*rand());
    }
    for(let i=0;i<3;i++)whisker([s*(.235+i*.040),.235+.018*i,.670-.02*i],unit([s*(.18+.20*i),.84,.42-.12*i]),
      .49+.27*rand(),[s*.10,.05-.05*i,-.22],.0024);
    for(let i=0;i<2;i++)whisker([s*(.66+.04*i),-.33-.05*i,.49],unit([s*.8,-.15,.45]),.40+.1*rand(),[s*.03,-.14,-.12],.0022);
  }
  for(const m of [...eyes,whiskers,curves]){m.V=new Float32Array(m.V);m.I=new Uint32Array(m.I)}
  return {body:{name:'Coat',data,I,lines,pos,count:N},hair:{data:new Uint8Array(hair,0,count*HAIR),count},eyes,whiskers,curves};
}
