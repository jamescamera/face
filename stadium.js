'use strict';

// Paint the stands once per lighting change or resize. The pitch and the
// gloves use the same pixels-per-metre as the WebGL figure at z=0.
const Stadium=(()=>{
 const skies=[
  ['#338ae5','#7fd9fb','#ffe9b8','#fffcdf','#9cd5e8','#5380a0','#18395a','#103153','#218657','#52c967','#03614b'],
  ['#6c64c8','#ff967a','#ffe79d','#ffecd0','#ef9283','#764d75','#402e58','#281e4d','#31736a','#8fbf50','#114b40'],
  ['#09234e','#284b99','#e778ae','#ad92d3','#535398','#3d4082','#20294a','#111b39','#107063','#4db379','#0c3940']
 ];
 const TAU=2*Math.PI;
 function size(layer,w,h,dpr){
  layer.width=Math.round(dpr*w);layer.height=Math.round(dpr*h);
  const c=layer.getContext('2d');
  c.setTransform(layer.width/w,0,0,layer.height/h,0,0);
  return c;
 }
 function poly(c,color,...xy){
  c.fillStyle=color;c.beginPath();c.moveTo(xy[0],xy[1]);
  for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
  c.closePath();c.fill();
 }
 function line(c,color,width,...xy){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(xy[0],xy[1]);
  for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
  c.stroke();
 }
 function oval(c,color,x,y,r,h=r){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,TAU);c.fill();
 }
 function grad(c,y,h,...colors){
  const g=c.createLinearGradient(0,y,0,h);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
 }
 function glow(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');oval(c,g,x,y,r);
 }
 function paint(c,v,zone){
  const {k,w,h,cx,ground:Y,top:T,half:A}=v;
  const [sky,blue,haze,sun,shade,metal,stand,base,grass,lit,dark]=skies[zone];
  const night=zone===2,H=Y-T,L=cx-A,R=cx+A;
  let seed=1227;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  document.body.style.setProperty('--zenith',sky);
  const rect=(color,x,y,a,b)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
  const horizon=Y-.17*H;
  rect(grad(c,0,horizon,sky,blue,haze),0,0,w,Y);
  const sunX=Math.max(.15*w,cx-A*1.11);
  glow(c,sunX,T+.04*H,H*.63,night?'#fcaafe40':'#fffbc389');
  if(!night)oval(c,'#fffadd',sunX,T+.024*H,H*.085);
  if(night)for(let i=0;i<140;i++)oval(c,'#fff9',rand()*w,rand()*horizon,rand()*1.1+.32);
  // Low banks of cumulus with a sunlit upper edge and a flat shadow below.
  function cloud(x,y,r){
   c.save();c.translate(x,y);c.scale(r,r);
   const puffs=Array.from({length:11},(_,i)=>[i*.23-1.15,.10+(.22+rand()*.31)*Math.sin(Math.PI*i/10)]);
   for(const [x,r] of puffs)oval(c,sun,x,-r*.28,r,r*.84);
   for(const [x,r] of puffs)oval(c,shade,x+.08,-r*.15+.08,r*.92,r*.75);
   oval(c,shade,.03,.08,1.68,.12);
   oval(c,sun,-.2,.21,1.28,.031);oval(c,sun,.89,.34,.73,.024);
   c.restore();
  }
  c.globalAlpha=night?.28:.82;
  for(let i=0;i<12;i++)cloud(rand()*w,T+H*(.18+rand()*.24),H*(.1+rand()*.25));
  cloud(w*.025,T-.11*H,H*.30);cloud(w*.94,T-.19*H,H*.24);
  c.globalAlpha=1;
  // The four banks of stadium lamps.
  function flood(x,y,r,sign){
   c.save();c.translate(x,y);c.scale(r*sign,r);c.rotate(.13);
   for(const d of [-1,1])line(c,metal,.048,d*.069,0,d*.13,2.2);
   for(let i=0;i<8;i++)line(c,metal,.023,-.08,i*.23,.08,i*.23+.12,-.08,i*.23+.23);
   rect(base,-.53,-.27,1.06,.61);rect(metal,-.51,-.29,1.02,.055);
   for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++){
    oval(c,'#d4e7f3',i*.14,j*.16,.06);
    oval(c,'#fffde6',i*.14,j*.16-.01,.048);
   }
   glow(c,0,0,.88,night?'#ffffffd9':'#ffffff57');
   if(night)poly(c,'#fffedc18',-.44,.22,.44,.22,4.4,3.5,1.6,3.5);
   c.restore();
  }
  for(const side of [-1,1]){
   flood(cx+side*Math.min(A*1.16,w*.373),T-.095*H,H*.184,-side);
   if(w>2.95*A)flood(cx+side*w*.449,T-.28*H,H*.245,-side);
  }
  // The bowl rises on both sides. Build the fascia, trusses and tiers
  // against the same curve, so the roof lines meet the seats at any aspect.
  const roof=x=>T+H*(.27-.39*((x-cx)/(.51*w))**2);
  const row=(x,y)=>roof(x)+(horizon-roof(x))*y;
  function band(color,a,b){
   c.beginPath();
   for(let i=0;i<=60;i++){const x=i*w/60;c.lineTo(x,row(x,a))}
   for(let i=60;i>=0;i--){const x=i*w/60;c.lineTo(x,row(x,b))}
   c.fillStyle=color;c.fill();
  }
  for(let x=H*.025;x<w;x+=H*.174){
   const y=roof(x),pole=H*(.05+rand()*.067);
   line(c,metal,1.25,x,y,x,y-pole);
   const col=rand()<.46?'#ff5943':rand()<.5?'#fffce4':'#2152bb';
   poly(c,col,x,y-pole,x+.065*H,y-pole-.008*H,x+.108*H,y-pole+.012*H,x+.077*H,y-pole+.025*H,x,y-pole+.039*H);
   poly(c,'#17304d38',x+.065*H,y-pole-.008*H,x+.077*H,y-pole+.025*H,x+.045*H,y-pole+.031*H);
  }
  band(base,0,1.05);band(metal,-.022,.012);band('#fffeeb',-.018,-.009);band(stand,.075,.103);
  for(let x=0;x<w;x+=.09*H){
   const b=x+.09*H;
   line(c,metal,1,x,roof(x),x,row(x,.076),b,roof(b));line(c,'#ffe7ab',1.5,x,row(x,.085),x+.05*H,row(x+.05*H,.085));
  }
  band(stand,.11,.946);
  // Tiny home and away ends. Interrupt seating with aisles and scarves.
  const colours=['#ff744c','#ffc284','#f5e7c9','#83c0e3','#2e68bc','#fff5d5','#112339'];
  for(let j=0;j<23;j++){
   const z=.14+j*.035,dx=H*(.009+.008*z);
   for(let x=0;x<w;x+=dx*(.8+.45*rand())){
    const y=row(x,z)+dx*(rand()-.5),section=Math.floor((x-cx)/(H*.49));
    if(Math.abs((x-cx)%(H*.49))<H*.022)continue;
    const colour=rand()<.46?(section%2?'#367cbd':'#ec604c'):colours[Math.floor(rand()*colours.length)];
    c.globalAlpha=(.18+.65*rand())*(night?.75:1);
    rect(colour,x,y,dx*.9,dx*.96);
    rect(rand()<.52?'#ffddb0':'#172036',x+.17*dx,y-.55*dx,.6*dx,.6*dx);
   }
  }
  c.globalAlpha=1;
  band('#09285247',.11,.95);band('#14224a99',.1,.18);band(base,.417,.53);band(metal,.53,.548);band('#ffb44b',.42,.43);
  for(let x=0;x<w;x+=H*.55){
   c.save();c.translate(x,row(x,.48));c.rotate(Math.atan((row(x+1,.48)-row(x,.48))));
   const size=H*.033;c.fillStyle='#ffeab9';c.font='900 italic '+size+'px Arial';
   c.fillText('★   FACE   F.C.   ★',0,size*.38);c.restore();
  }
  // Pitch markings converge towards a vanishing point above the goal line.
  rect(grad(c,horizon,h,grass,lit,grass,dark),0,horizon,w,h-horizon);
  const vp=Y-H*.34;
  for(let i=-14;i<=14;i+=2){
   const a=i*H*.36,b=a+H*.36,d=(h-vp)/(horizon-vp);
   poly(c,'#045c4224',cx+a,horizon,cx+b,horizon,cx+b*d,h,cx+a*d,h);
  }
  for(let i=0;i<Math.min(14000,w*9);i++){
   const y=horizon+rand()*(h-horizon),n=.5+(y-horizon)/(h-horizon);
   rect(i%2?'#eefca21c':'#053f3420',rand()*w,y,rand()*n*2.6,n*.94);
  }
  const chalk='#fffde6d4',goalLine=Y-H*.022;
  for(const j of [-1,1]){
   const a=(A+H*.105)*j,d=(h-vp)/(goalLine-vp);
   line(c,chalk,.012*H,cx+a,goalLine,cx+a*d,h);
  }
  rect(chalk,0,goalLine,w,H*.013);
  const box=Y+.24*H;
  rect('#f9ffe9a3',0,box,w,H*.021);
  rect(grad(c,Y,h,'#05363200','#003d36bb'),0,Y,w,h-Y);
  // LED advertising boards.
  const board=horizon-.112*H;
  rect(base,0,board,w,.12*H);
  const step=H*.81;
  for(let i=-Math.ceil(w/step);i<=Math.ceil(w/step);i++){
   const x=cx+(i-.5)*step;
   rect(i%2?'#f55331':'#123f75',x+1,board+2,step-2,.104*H);
   c.font='italic 1000 '+H*.064+'px Arial';c.textAlign='center';c.fillStyle='#fffceb';
   c.fillText(i%2?'///  KEEPER  ///':'★   FACE  FC   ★',x+step/2,board+H*.082);
  }
  if(night)glow(c,w*.26,board,H*.65,'#d78dff38');
  // Recessed net. Draw back, top and side faces separately.
  const left=L+H*.087,right=R-H*.087,back=Y-H*.12,rise=T+H*.078;
  poly(c,'#0015355c',L,T,R,T,R,Y,L,Y);
  poly(c,'#05293c52',L,Y,left,back,right,back,R,Y);
  poly(c,'#123e4745',L,T,R,T,right,rise,left,rise);
  const net='#fffde65c',twine=Math.max(.52,H*.00265),count=Math.round(2*A/(H/18));
  for(let i=0;i<=count;i++){
   const t=i/count,x=L+2*A*t,u=left+(right-left)*t;
   line(c,net,twine,x,T,u,rise,u,back);
  }
  for(let i=0;i<=18;i++){
   const a=T+H*i/18,b=rise+(back-rise)*i/18;
   line(c,net,twine,L,a,left,b,right,b,R,a);
  }
  for(let i=1;i<=2;i++){
   const x=i*H*.029;
   line(c,net,twine,L+x,Y-H*.04*i,L+x,T+H*.026*i,R-x,T+H*.026*i,R-x,Y-H*.04*i);
  }
  // Metal posts and the net's cast shadow.
  const width=H*.036;
  c.lineJoin='round';
  line(c,'#03253263',width*.75,L,Y,L+.22*H,Y+.046*H,R+.22*H,Y+.046*H,R,Y);
  line(c,'#143451b3',width*1.17,L+1,Y,L+1,T+1,R+1,T+1,R+1,Y);
  line(c,'#bfdae0',width,L,Y,L,T,R,T,R,Y);
  line(c,'#fffeef',width*.68,L-width*.15,Y,L-width*.15,T-width*.15,R-width*.15,T-width*.15,R-width*.15,Y);
  for(const x of [L,R]){
   oval(c,'#053d3c73',x,Y,width*1.2,width*.23);
   rect('#f45935',x-width*.49,Y-width*1.5,width*.98,width*.29);
  }
 }

 // Truncate an icosahedron to get twelve pentagons and twenty hexagons.
 // Subdivide the seams onto the sphere so they curve as the ball turns.
 function football(){
  const points=[],phi=(1+Math.sqrt(5))/2,faces=[];
  for(let i=0;i<3;i++)for(const x of [-1,1])for(const y of [-phi,phi]){
   const v=[0,x,y];points.push(vec.unit(v.slice(i).concat(v.slice(0,i))));
  }
  const cut=(a,b)=>vec.unit(vec.mix(a,b,1/3));
  function face(p){
   const rim=[];
   for(let i=0;i<p.length;i++)for(let j=0;j<4;j++)rim.push(vec.unit(vec.mix(p[i],p[(i+1)%p.length],j/4)));
   faces.push({dark:p.length===5,rim});
  }
  for(const [i,a] of points.entries()){
   const near=points.filter(b=>b!==a&&vec.dot(a,b)>.4),u=vec.unit(vec.cross(a,near[0])),v=vec.cross(a,u);
   const angle=p=>Math.atan2(vec.dot(p,u),vec.dot(p,v));
   near.sort((a,b)=>angle(a)-angle(b));
   face(near.map(b=>cut(a,b)));
   for(let j=0;j<5;j++){
    const b=near[j],d=near[(j+1)%5];
    if(points.indexOf(b)>i&&points.indexOf(d)>i)face([cut(a,b),cut(b,a),cut(b,d),cut(d,b),cut(d,a),cut(a,d)]);
   }
  }
  return faces;
 }
 let panels;
 function ball(c,x,y,r,a,gold){
  panels??=football();
  c.save();c.translate(x,y);c.rotate(a*.48);c.scale(r,r);
  const light=gold?'#ffdc41':'#fffef2',ink=gold?'#d2610d':'#0d203e';
  oval(c,light,0,0,1);c.clip();
  const co=Math.cos(a),si=Math.sin(a);
  c.lineWidth=.018;c.lineJoin='round';c.strokeStyle=gold?'#b96728':'#526078';
  for(const {dark,rim} of panels){
   c.beginPath();
   let visible=false;
   for(const [px,y,pz] of rim){
    const x=px*co-pz*si,z=px*si+pz*co;
    if(z>=0)visible=true;
    const k=z<0?1.026/Math.hypot(x,y):1;
    c.lineTo(k*x,k*y);
   }
   if(!visible)continue;
   c.closePath();c.fillStyle=dark?ink:light;c.fill();c.stroke();
  }
  c.rotate(-a*.48);
  const g=c.createRadialGradient(-.38,-.49,.04,-.26,-.27,1.32);
  g.addColorStop(0,'#ffffff6b');g.addColorStop(.36,'#ffffff00');g.addColorStop(.7,'#08153421');g.addColorStop(.92,'#00133890');g.addColorStop(1,'#00133640');
  oval(c,g,0,0,1);
  c.restore();
  c.strokeStyle='#0a1c3e';c.lineWidth=Math.max(1,.044*r);c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
 }
 function glove(c,g,x,y,r,rot,age){
  const s=g.sign,impact=Math.exp(-age*13);
  c.save();c.translate(x,y);c.rotate(rot);c.scale(s*r*(1+impact*.25),r*(1-impact*.13));
  const navy='#0b2246',foam=grad(c,-1,1,'#fffff8','#eff5fe','#91afc8');
  c.lineWidth=.115;c.strokeStyle=navy;
  function pad(color,x,y,w,h,r){
   c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();c.stroke();
  }
  pad(navy,-.51,.31,1.09,.81,.17);
  pad('#ff6332',-.58,.61,1.24,.38,.09);
  line(c,'#ffeacb',.08,-.44,.74,.02,.74);
  // Padded fingers, a separate thumb and a ridged palm.
  c.lineCap='round';
  for(const [u,v,z] of [[-.37,-.96,-.10],[-.07,-1.15,0],[.26,-1.09,.055],[.55,-.87,.12],[-.67,-.25,-.48]]){
   for(const [color,a] of [[navy,.48],[foam,.345],['#ffffff',.10]])line(c,color,a,u+z,v,u,.02);
  }
  c.beginPath();c.moveTo(-.79,-.09);c.quadraticCurveTo(-.74,.27,-.42,.57);c.lineTo(.46,.57);
  c.quadraticCurveTo(.76,.18,.71,-.38);c.lineTo(-.52,-.40);c.closePath();
  c.fillStyle=foam;c.fill();line(c,navy,.112,-.77,-.02,-.42,.53,.45,.53,.69,.1);
  line(c,'#9cb3cc',.078,-.38,-.13,-.05,-.24,.43,-.18);
  line(c,'#f8fff8',.085,-.34,-.03,0,-.14,.42,-.08);
  c.restore();
 }

 function create(){
  const back=$('#stadium'),front=$('#match'),ui=$('#keeperUI'),shade=$('#shadow');
  let v,ctx,cache='',painted=-1;
  function layout(cam,w){
   const {w:width,h:height}=cam,small=height<419&&width/height>1.22;
   const k=Math.min(width*.455/2.18,height*(small?.57:.495)/Keeper.HEIGHT);
   const half=Math.min((small?width*.18:width*.455),k*3.52);
   const dpr=Math.min(devicePixelRatio,2.5,2680/Math.max(width,height)),key=[width,height,dpr].join();
   if(cache!==key){
    cache=key;painted=-1;
    const cx=width/2,ground=height*(small?.51:.485)+Keeper.HEIGHT*k/2,top=ground-Keeper.HEIGHT*k;
    v={k,half,cx,ground,top,w:width,h:height,dpr,small};
    ctx=size(front,width,height,dpr);
    ui.style.setProperty('--sky',Math.max(28,top-k*.39)+'px');
    ui.style.setProperty('--grass',ground+k*.22+'px');
   }
   w.half=half/k;
   const zone=(w.round-1)%skies.length;
   if(zone!==painted){paint(size(back,width,height,dpr),v,zone);painted=zone}
   Object.assign(cam,{centre:[0,Keeper.HEIGHT/2,0],framing:1,shift:0,z:k*BODY_VIEW.distance*2,lens:[0,1-(v.top+v.ground)/height]});
  }
  function draw(w,menu,bits,c=ctx){
   const {cx,k,ground:Y,half}=v,t=w.time;
   if(c===ctx){
    c.clearRect(0,0,v.w,v.h);
    shade.style.cssText='left:'+(cx+w.lean*k*.32)+'px;top:'+Y+'px;width:'+k*2.1+'px;height:'+k*.27+'px;opacity:'+(1-.34*w.lift);
   }
   for(const name of ['L','R']){
    const g=w[name],x=cx+g.x*k,y=Y-g.y*k;
    const rot=Math.atan2(g.x-.16*g.sign-w.lean*.58,g.y-2.10-w.lift*.34+w.dip*.26);
    const tilt=g.until>t?rot:.42*g.sign+.08*Math.sin(t*4);
    glove(c,g,x,y,k*.234,tilt,t-g.hit);
   }
   // On the title screen he tosses the ball from hand to hand.
   if(menu){
    ball(c,cx+w.toss.x*k,Y-w.toss.y*k,k*.306,t*2.5,false);
   }
   for(const s of w.shots){
    const at=Keeper.target(s),x=cx+at.u*half,y=Y-k*at.y,f=s.age/s.duration;
    const g=w[at.u<0?'R':'L'],on=Math.hypot(g.x-at.u*w.half,g.y-at.y)<.47;
    const late=s.duration-s.age<=Keeper.PERFECT;
    const col=on?'#62ff86':late?'#ff74b8':s.gold?'#ffde1d':'#dcff44',r=k*.343,R=r*(1.06+(1-f)*.89);
    c.save();c.translate(x,y);
    c.strokeStyle='#081933';c.lineWidth=.085*k;
    for(const radius of [r,R]){
     c.beginPath();c.arc(0,0,radius,0,TAU);
     c.strokeStyle='#092948bd';c.lineWidth=.078*k;c.stroke();
     c.strokeStyle=radius===r||late?col:'#fffde4';c.lineWidth=(radius===r?.055:.029)*k;c.stroke();
    }
    oval(c,col+'33',0,0,r);
    if(!on){
     for(let i=0;i<4;i++){
      c.rotate(TAU/4);line(c,'#07264e',k*.092,0,r-.096*k,0,r+.062*k);line(c,col,k*.055,0,r-.096*k,0,r+.062*k);
     }
     oval(c,col,0,0,.05*k);
    }
    c.restore();
   }
   for(const s of w.shots){
    const f=Math.min(1,s.age/s.duration);
    function track(f){
     // Project a rising, spinning kick. At contact the centre is the ring.
     const z=f/(2-f),curve=Math.sin(Math.PI*f);
     return [cx+(s.from+(s.u-s.from)*z)*half+s.bend*k*curve*.68,
      Y+Math.min((v.h-Y)*.66,(v.h-Y)*.84-.69*k)*(1-z)-s.y*k*z-curve*k*(.48+(s.n%3)*.16),k*(.21+.48*(1-z))];
    }
    const [x,y,r]=track(f);
    if(s.gold)glow(c,x,y,r*1.86,'#ffcd00ed');
    if(!reduced.matches){
     for(let i=8;i>0;i--){
      const [a,b]=track(Math.max(0,f-i*.013));
      oval(c,s.gold?'#ffb9204a':'#ffffee35',a,b,r*(1-i*.093));
     }
    }
    ball(c,x,y,r,f*7.3*Math.sign(s.u),s.gold);
   }
   const last=w.last,age=last?t-last.time:9;
   if(age<.57){
    const {u,y,saved,gold,perfect}=last,a=cx+u*half,b=Y-y*k;
    c.save();
    c.globalAlpha=Math.min(1,(.57-age)*5);
    if(saved){
     if(!reduced.matches){
      c.strokeStyle=perfect?'#edff2f':'#fff';c.lineWidth=.05*k* Math.max(.01,1-age*2);
      c.beginPath();c.arc(a,b,k*(.21+age*1.6),0,TAU);c.stroke();
     }
     const speed=perfect?1.65:1;
     ball(c,a+Math.sign(u)*k*age*(perfect?-1.8:3.7),b+(age*age*9-age*5)*k*speed,k*(.22+speed*age*age*2.9),age*15,gold);
    }else{
     const q=Math.min(1,age*5),drop=Math.min(y-.17,Math.max(0,age-.16)**2*11),x=a-u*k*.31*q;
     ball(c,x,b+k*(drop+.08*q),k*(.215-.053*q),age*9,gold);
     // Tighten the mesh around the ball as it hits the net.
     for(let i=-2;i<=2;i++){
      const j=i*.15*k;
      line(c,'#fffbd973',1,a+j,b-.54*k,x+j*.75,b+.06*k,a+j,b+.5*k);
      line(c,'#fffbd973',1,a-.54*k,b+j,x,b+.06*k+j*.75,a+.54*k,b+j);
     }
    }
    c.restore();
   }
   for(const p of bits){
    const age=t-p.time;
    c.save();c.globalAlpha=Math.max(0,1-age/p.life);c.fillStyle=p.color;
    c.translate(cx+p.u*half+p.vx*age*k,Y-((p.y+p.vy*age)-6*age*age)*k);c.rotate(p.angle+age*14);
    c.fillRect(-.024*k,-.057*k,.048*k,.114*k);c.restore();
   }
  }
  // Render the souvenir afresh at print size, including on a small phone.
  // Only read back the 3D player when a card is requested.
  function card(w,pose,render){
   const out=document.createElement('canvas'),c=out.getContext('2d');
   const border=24,width=1080,pad=v.k*.47;
   const sw=Math.min(v.w,v.half*2+pad*2),sy=Math.max(0,v.top-pad*1.5);
   const sh=Math.min(v.h-sy,v.ground+pad-sy),height=Math.round(width*sh/sw);
   const navy='#0a2342',milk='#fffeee',lemon='#e0ff42';
   out.width=width+2*border;out.height=height+412;
   c.fillStyle=navy;c.fillRect(0,0,out.width,out.height);
   c.translate(border,0);
   const label=(text,x,y,size,align='left',colour=milk,italic=false)=>{
    c.fillStyle=colour;c.font=(italic?'italic ':'')+'900 '+size+'px Arial, sans-serif';c.textAlign=align;
    c.fillText(text,x,y,width*.54);
   };
   label('KEEPER',8,126,119,'left',milk,true);
   label(w.score.toLocaleString('en')+' PTS',width-10,122,77,'right',lemon,true);
   const ratio=width/sw;
   render(Math.min(ratio,3072/Math.max(v.w,v.h)));
   c.save();
   c.beginPath();c.rect(0,160,width,height);c.clip();
   c.translate(0,160);c.scale(ratio,ratio);c.translate(-(v.w-sw)*.5,-sy);
   paint(c,v,painted);
   oval(c,'#08182d3d',v.cx+pose.lean*v.k*.32,v.ground,v.k*.85,.068*v.k);
   c.drawImage(canvas,0,0,v.w,v.h);
   draw(pose,false,[],c);
   c.restore();
   c.translate(0,160+height);
   c.fillStyle=lemon;c.fillRect(0,0,width,161);
   const values=[['SAVES',w.saves],['PERFECT',w.perfect],['BEST STREAK',w.chain]];
   values.forEach(([name,val],i)=>{
    const x=width*(i+.5)/3;
    if(i)line(c,navy,3,x-width/6,28,x-width/6,133);
    label(''+val,x,87,78,'center',navy,true);label(name,x,132,29,'center',navy);
   });
   label('★   FACE  FC   ★',8,221,31);
   label('ROUND '+String(w.round).padStart(2,'0'),width-8,221,31,'right');
   return out;
  }
  return {layout,draw,card,get view(){return v},reset(){cache='';shade.style.cssText='';document.body.style.removeProperty('--zenith')}};
 }
 return {create};
})();
