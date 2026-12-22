'use strict';

// Hotel Yoshi. Three canvas layers share the projection of the 3D passenger.
// The walls, lights, carpet and brasswork are painted just once per resize.
function createHotel(){
 const back=$('#liftCab'),air=$('#liftAir'),art=$('#liftArt'),controls=$('#liftControls');
 const pi=Math.PI,ink='#261c28',wine='#701e26',dark='#0b3033',paper='#fff3cd',gold='#ffc96a';
 const view={};
 let c,W,H,X,Y,k,cx,catX,room,unit,scale,side,metric='',signY,signScale,roll=0,printing=false;
 function gradient(g,cols){
  cols.forEach((x,i)=>g.addColorStop(i/(cols.length-1),x));return g;
 }
 const vgrad=(y,h,...cols)=>gradient(c.createLinearGradient(0,y,0,y+h),cols);
 const hgrad=(x,w,...cols)=>gradient(c.createLinearGradient(x,0,x+w,0),cols);
 const halo=(x,y,r,...cols)=>gradient(c.createRadialGradient(x,y,0,x,y,r),cols);
 const brass=(x,w)=>hgrad(x,w,'#a35c23','#ffe696','#c18238','#ffdf79','#a75e25');
 const rail=(y,h)=>vgrad(y,h,'#e7a64e','#fff3ac','#f2bd5b','#985026','#6c351e');
 function finish(fill,stroke,line){
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
 }
 function box(x,y,w,h,r,fill,stroke,line=1){
  c.beginPath();c.roundRect(x,y,w,h,r);finish(fill,stroke,line);
 }
 function oval(x,y,w,h,fill,stroke,line=1,a=0){
  c.beginPath();c.ellipse(x,y,w,h,a,0,2*pi);finish(fill,stroke,line);
 }
 function path(d,fill,stroke,line=1){
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke(p)}
 }
 function poly(pts,fill,stroke,line=1){
  c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
  if(fill)c.closePath();finish(fill,stroke,line);
 }
 function text(str,x,y,size,col,max=1e4,outline=null,line=3,font='Arial, sans-serif'){
  c.font='900 '+size+'px '+font;c.textAlign='center';c.textBaseline='middle';
  if(outline){c.strokeStyle=outline;c.lineWidth=line;c.strokeText(str,x,y,max)}
  c.fillStyle=col;c.fillText(str,x,y,max);
 }
 function at(x,y,s=1,a=0,sy=s){c.save();c.translate(x,y);c.rotate(a);c.scale(s,sy)}
 function end(){c.restore()}
 function star(x,y,r,col){
  at(x,y,r);path('M0 -1Q.12 -.09 .8 0Q.12 .09 0 1Q-.12 .09 -.8 0Q-.12 -.09 0 -1',col);end();
 }
 function surface(layer){
  c=layer.getContext('2d');
  c.setTransform(layer.width/W,0,0,layer.height/H,0,0);
  c.clearRect(0,0,W,H);c.lineJoin='round';c.lineCap='round';
 }
 function layout(cam){
  const {w,h}=cam;
  const ratio=printing?1:Math.min(devicePixelRatio,2.5,2600/Math.max(w,h));
  const key=[w,h,ratio,printing].join('/');
  if(metric!==key){
   metric=key;side=h<452&&w/h>1.5;
   unit=printing?h/570:Math.min(h/(side?555:720),w/331);
   W=w/unit;H=h/unit;cx=W/2;
   room=Math.min(side?W*.237:W*.5,side?251:334);
   const footer=printing?47:side?56:Math.max(174,106/unit+39);
   Y=H-footer;
   k=Math.min((Y-127)/4.05,room*.552,120);
   X=cx-Math.min(room*.415,k*1.085);
   catX=cx+Math.min(room*.414,k*1.10);
   scale=Math.min(room/198,k/87,1.20);
   signY=printing?69:side?61:Math.max(73,(Y-4.1*k)*.51);
   signScale=Math.min((room*2-12)/360,printing?1:side?.87:1.12);
   Object.assign(view,{W,H,X,Y,k,cx,room,catX,side,unit});
   for(const layer of [back,air,art]){
    layer.width=Math.round(w*ratio);layer.height=Math.round(h*ratio);
   }
   controls.classList.toggle('side',side);
   const style=controls.style;
   const prop=(key,value)=>style.setProperty('--'+key,value*unit+'px');
   prop('unit',1);prop('controls-top',side?H*.52:Y+30);
   prop('controls-x',side?(W+cx+room)*.5:cx);
   prop('controls-width',side?cx-room-28:Math.min(W-16,440));
   surface(back);interior();
  }
  Object.assign(cam,{centre:[0,1.55,0],framing:1,shift:0,z:k*unit*2*BODY_VIEW.distance,
   lens:[2*X/W-1,1-2*(Y-1.55*k)/H]});
 }
 function project([x,y,z]){
  const f=k*BODY_VIEW.distance/(BODY_VIEW.distance-z);
  return [X+x*f,Y-1.55*k-(y-1.55)*f];
 }

 // Gilded wall sconces, bell pushes and a pair of parlour palms.
 function lamp(x,y,s){
  at(x,y,s);
  oval(0,-5,117,117,halo(0,-5,117,'#ffbd5099','#f5a43025','#f6c55000'));
  box(-15,-42,30,91,9,brass(-15,30),'#51291d',2);
  box(-10,-35,20,77,5,dark);
  for(const sign of [-1,1]){
   box(-15,sign*36-4,30,9,4,rail(sign*36-4,9),'#824722');
   oval(0,sign*46,5,7,rail(sign*46-7,14));
  }
  box(-12,-33,24,66,10,hgrad(-12,24,'#ffc567','#fffbe2','#ffffed','#ffcc69'),'#fbab55',1.8);
  for(const i of [-8,8])box(i,-29,1,58,0,'#eba242a8');
  oval(0,0,57,57,halo(0,0,57,'#fff5a95c','#fff4a500'));
  end();
 }
 function palm(x,y,s){
  at(x,y,s);oval(0,-2,90,14,'#160b13a8');
  for(let i=0;i<13;i++){
   at(0,-63,.76+.29*Math.sin(i*8),-.99+2*i/12);
   const fill=hgrad(-24,48,'#082729',i%3===0?'#24735e':'#135949','#092928');
   path('M0 0Q-44 -74 0 -154Q47 -98 0 0',fill,dark,2);
   path('M0 0V-147M0 -38L-15 -78M0 -76L13 -109M0 -95L-11 -122',null,'#71a46488',1.6);end();
  }
  path('M-50 -73L-38 0H38L50 -73Z',brass(-50,100),ink,3);
  for(let i=-3;i<=3;i++)poly([i*13,-68,i*9,-5],null,'#65331488',2);
  box(-53,-73,106,10,4,rail(-73,10),ink,2);
  box(-40,-10,80,10,3,rail(-10,10),ink,2);end();
 }
 function buttons(x,y,s){
  at(x,y,s);
  box(-23,-70,46,153,17,brass(-23,46),'#0b2528',3);
  box(-19,-66,38,144,15,'#543020','#ffe7a0');
  poly([-9,-43,0,-55,9,-43],gold);
  for(let i=0;i<5;i++)for(const j of [-9,9]){
   oval(j,-27+i*19,7.5,7.5,rail(-35+i*19,16),'#230f0d',1.5);
   oval(j,-27+i*19,4.5,4.5,i===1&&j<0?'#fffed6':'#80341d');
  }
  box(-11,60,22,6,3,rail(60,6));end();
 }
 function interior(){
  const floor=Y-67,edge=room*.80;
  box(0,0,W,H,0,vgrad(0,H,'#0b3739','#18423c','#062226','#131a20'));
  at(cx,0);
  for(let i=-Math.ceil(W/170);i<=Math.ceil(W/170);i++){
   const x=85*i;
   box(x-34,6,68,floor,32,null,'#bf94404f',2);
   box(x-27,15,54,floor,27,null,'#bf94403f');
   for(let j=55;j<floor;j+=86)poly([x,j-38,x+25,j,x,j+38,x-25,j],'#153f3955','#bf994333');
  }
  const sideSpace=cx-room;
  if(sideSpace>70&&!side){
   for(const d of [-1,1]){
    lamp(d*(room+Math.min(200,sideSpace*.52)),floor*.31,1.12);
    palm(d*(room+Math.min(200,sideSpace*.52)),Y+22,Math.min(1.29,sideSpace/276));
   }
  }
  box(-room,-6,room*2,floor+7,0,hgrad(-room,room*2,'#0a302e','#237164','#317e6b','#237164','#0a302e'));
  box(-room,-6,room*2,floor+7,0,vgrad(0,floor,'#0b3739','#14484100','#73cb8c0d','#001e22a6'));
  // Fan inlays on the back wall.
  const rib=edge*.31;
  for(const d of [-1,1]){
   at(0,0,d,0,1);
   for(let j=0;j<=15;j++){
    const u=j/15;
    poly([0,floor,edge*u,101-85*u],null,'#ecc56938',1.1);
   }
   for(const x of [rib,rib+5,edge-7,edge]){
    box(x,12,x>rib+5?2:1.4,floor,0,'#efc162a1');
   }
   for(let j=0;j<4;j++){
    const x=edge-j*4;
    poly([x,floor,x,85+j*4,x-44,41+j*4,0,41+j*4],null,'#fcca7259',1.5);
   }
   poly([edge,34,room,5,room,Y-17,edge,floor],'#0d3736a6');
   for(let j=1;j<4;j++)box(edge+j*(room-edge)/4,18,1.35,floor-12+j*12,0,'#ffce7b59');
   const lightScale=Math.min(room/253,1.1);
   lamp(room*.865,Math.max(signY+84,floor*.42),lightScale);
   for(const dy of [0,9,61]){
    const y=floor-65+dy;
    poly([edge,y,room,y+36,room,y+43,edge,y+7],'#9e623b','#361c19');
    poly([edge,y,room,y+36],null,'#f8c572',2);
   }
   end();
  }
  box(-edge,floor-66,2*edge,67,0,hgrad(-edge,2*edge,'#291011','#66342a','#301416'));
  box(-edge,floor-66,2*edge,10,0,rail(floor-66,10));
  box(-edge,floor-7,2*edge,7,0,rail(floor-7,7));
  const handrail=floor-118;
  for(const d of [-1,1]){
   poly([edge*d,handrail,room*d,handrail+28],null,'#613921',13);
   poly([edge*d,handrail-3,room*d,handrail+25],null,'#edb85d',6);
  }
  box(-edge-3,handrail-6,2*edge+6,13,6,rail(handrail-6,13),'#653110',1);
  if(room>245)buttons(-room*.712,handrail-83,.83);
  // Velvet carpet with a woven diamond pattern and perspective borders.
  c.save();
  poly([-edge,floor,edge,floor,room,Y-25,room,H,-room,H,-room,Y-25],
   vgrad(floor,H-floor,'#651d27','#aa3031','#6d182b','#350e1b'));
  c.clip();
  for(let i=-20;i<=20;i++)for(const d of [-1,1]){
   poly([i*30,floor,i*30*1.75+d*280,H],null,'#f8995940',1.2);
  }
  for(const d of [-1,1])for(const j of [0,7]){
   poly([(edge-21+j)*d,floor,(edge+103+j*2)*d,H],null,'#e9ae477d',j?2:4);
  }
  box(-room,Y+10,room*2,H-Y,0,vgrad(Y+10,H-Y,'#29031800','#35091799','#260713'));
  c.restore();
  for(const d of [-1,1]){
   at(room*d,0,d,0,1);
   box(-11,0,28,H,0,brass(-11,28),'#512319',1.5);
   box(-3,0,5,H,0,'#44271f');box(6,0,27,H,0,'#0e2629','#a66532',2);
   box(14,0,2,H,0,'#d19a5d');end();
  }
  if(side)box(room+15,0,cx-room,H,0,'#04272777');
  box(-cx,0,W,48,0,vgrad(0,48,'#0b3739','#0b373900'));
  end();
 }

 // A marquee that becomes the floor indicator when the doors close.
 function marquee(w,record){
  const t=w.time,menu=w.phase==='menu',over=w.phase==='over',pause=w.phase==='pause';
  at(cx,signY,signScale);
  for(const d of [-1,1]){
   at(0,0,d,0,1);
   for(let i=0;i<3;i++)box(113,-23+i*16,63-9*i,12,5,rail(-23+i*16,12),'#351e1a',2);
   end();
  }
  const frame='M-145 -28Q-145 -45 -128 -45H-81L-65 -56H65L81 -45H128Q145 -45 145 -28V30Q145 45 130 45H63L51 55H-51L-63 45H-130Q-145 45 -145 30Z';
  at(0,7);path(frame,'#0e2324ab',dark,7);end();
  path(frame,'#491724',ink,10);path(frame,null,rail(-56,112),7);
  at(0,0,.96,0,.917);path(frame,vgrad(-57,112,'#b02b26','#8b1925','#5b1321'),'#ffd889',1);end();
  for(const d of [-1,1]){
   for(let j=-2;j<=2;j++)oval(d*134,j*14,2.6,2.6,'#ffe5a3','#6f2d14',.8);
   for(let j=0;j<4;j++)oval(d*(82+14*j),-35,2.2,2.2,paper);
   for(let j=0;j<5;j++)oval(d*(68+14*j),35,2.2,2.2,paper);
  }
  if(menu){
   text('H O T E L   Y O S H I',0,-38,12,paper,130);
   // Hand-lettered condensed capitals with enamel highlights.
   const letters=[
    'M-119 -22H-105V14H-86V26H-119Z',
    'M-81 -22H-67V26H-81Z',
    'M-61 -22H-28V-10H-47V-3H-32V8H-47V26H-61Z',
    'M-24 -22H12V-10H1V26H-13V-10H-24Z',
    'M42 -23C15 -23 15 27 42 27S69 -23 42 -23ZM42 -11C50 -11 50 15 42 15S34 -11 42 -11Z',
    'M66 -22H94V-10H79V-3H92V8H79V26H66Z',
    'M99 -22H126V-10H112V-3H125V8H112V26H99Z'
   ].join(' ');
   at(-3,-2,.99,0,1);
   at(0,4);path(letters,'#a75a1d','#491321',5);end();
   path(letters,vgrad(-24,52,'#ffffe4','#fff2bd','#ffc150'),'#4d1321',3);
   path(letters,null,'#fff1a3',1.3);end();
   for(let i=-2;i<=2;i++)star(i*17,40,6.4,gold);
  }else{
   const urgent=w.left<=5,score=String(Lift.level(w)).padStart(2,'0');
   const caught=w.cat==='busted',notice=caught?(w.loss?'BUSTED  −'+w.loss:'BUSTED'):w.scored?'CLEAN  +1':'H O T E L   Y O S H I';
   const headline=pause?'P A U S E D':over?(record?'N E W   B E S T':'C H E C K O U T'):notice;
   text(headline,0,-38,over||pause||!caught&&!w.scored?12:16,w.scored&&!caught&&!over?'#edff9b':paper,130);
   box(-123,-25,246,56,12,vgrad(-25,56,'#1a1922','#40232a'),gold,1.7);
   if(over){
    text('FLOOR  '+score,0,5,43,paper,215);
   }else{
    text('FLOOR',-92,4,13,gold,52);
    text(score,-41,5,42,paper,50);
    box(0,-15,1,36,0,'#fff1c844');
    text(Math.ceil(w.left),46,5,42,urgent?'#ff8364':paper,50);
    text('SEC',94,4,13,gold);
   }
   if(over){
    for(let i=0;i<5;i++)star((i-2)*17,41,6.5,i<Math.max(1,5-w.caught)?gold:'#490e19');
   }
   else if(w.boost)text('2× TURBO',0,42,14,'#ffdf74');
   else for(let i=0;i<3;i++){
    const lit=i<w.chain;
    oval((i-1)*23,42,6,6,lit?'#fff3a8':ink,lit?'#ffaa33':'#e6a867',1.6);
   }
   if(!over&&!pause&&w.speed>1)for(const d of [-1,1])for(let i=0;i<3;i++){
    const y=18-17*i;
    if((i+1)===Math.floor(t*7)%4)star(154*d,y,6,paper);
   }
  }
  end();
 }

 function luggage(){
  // The cases on the trolley have mismatched handles, straps and brass corners.
  oval(0,0,102,13,'#2f0815a0');
  for(const d of [-1,1]){
   oval(52*d,-9,10,10,ink,dark,2);oval(52*d,-9,5,5,rail(-14,10));
  }
  box(-84,-28,168,12,5,rail(-28,12),ink,3);
  function suitcase(y,width,h,top,bottom){
   const l=-width/2;
   box(l,y,width,h,8,vgrad(y,h,top,bottom),ink,3);
   box(l+4,y+4,width-8,h-8,5,null,'#fff3ac70');
   box(l,y+h*.45,width,3,0,'#190e2088');
   for(const d of [-1,1]){
    const x=width*.275*d;
    box(x-5,y,10,h,2,hgrad(x-5,10,'#552522','#994526','#552522'),ink,1.6);
    box(x-6,y+h*.33,12,12,3,null,gold,2.2);
    for(const a of [y+8,y+h-8]){
     box((width/2-9)*d-6,a-5,12,10,3,rail(a-5,10),'#381a1c');
    }
   }
   box(-17,y+h*.32,34,12,5,ink,gold,2);
   for(const d of [-1,1])oval(d*12,y+h*.32+6,2,2,gold);
  }
  suitcase(-74,153,46,'#b96434','#77311f');
  suitcase(-115,139,41,'#268d86','#125458');
  at(-28,-80,1,-.16);
  box(-32,-10,64,21,4,'#ffe29d','#402319',2);
  text('YOSHI',0,1,14,'#62211c');end();
 }
 function bell(x,y,press){
  at(x,y);
  box(-29,-7,58,9,4,ink);box(-25,-9,50,4,2,rail(-9,4),ink);
  at(0,press*4);
  box(-3,-37,6,14,2,brass(-3,6),ink);
  box(-9,-40,18,6,3,rail(-40,6),ink,2);end();
  path('M-23 -10Q-22 -31 0 -31Q22 -31 23 -10Z',brass(-23,46),ink,2);
  path('M-16 -16Q-14 -23 -8 -25',null,paper,3);
  box(-24,-14,48,4,2,rail(-14,4),'#85451d');end();
 }
 function yoshi(w,still){
  const t=still?0:w.time,menu=w.phase==='menu',over=w.phase==='over';
  const z=!menu&&!over&&w.cat==='sleep',wake=!over&&w.cat==='stir',mad=!over&&w.cat==='busted';
  const look=menu||over,breath=Math.sin(t*3.8),blink=look&&t%3.5>3.34;
  const alarm=w.age/w.limit,hit=mad?Math.max(0,1-w.age*4):0;
  const bob=still?0:(z?breath*2:breath*.88)+hit*6;
  at(catX,Y+7,scale);luggage();
  // A tail curling over the teal suitcase.
  at(42,-144,1,.17*Math.sin(3.1*t));
  const tail='M0 0C52 -20 52 57 26 50Q11 47 21 34';
  path(tail,null,ink,23);path(tail,null,'#596574',18);
  path('M27 -1Q49 12 33 41',null,'#86909d',4);end();
  oval(3,-141,57,48,halo(10,-166,77,'#aeb8bf','#7d8996','#465363'),ink,3);
  oval(-6,-144,32,29,vgrad(-172,56,'#9aabba','#d6d7d1'));
  function paw(x,y,a){
   at(x,y,1,a);
   oval(0,0,18,12,vgrad(-10,21,'#939da9','#ccd3d5'),ink,2.5);
   for(const i of [-5,4])poly([i,10,i,5],null,'#5a6274',1.5);end();
  }
  paw(30,-118,-.14);
  box(-35,-160,70,14,7,'#b41e2a',ink,2);
  oval(1,-145,11,11,rail(-156,22),ink,2);
  oval(1,-141,2.6,2.6,ink);
  at(0,-210+bob,1,(z?.115:mad?-.105:-.025)+.018*breath,z?.922+.01*breath:1);
  for(const d of [-1,1]){
   at(43*d,-34,d,0,1);
   at(0,0,1,mad?.96:wake?.32+.22*Math.sin(t*37):.08);
   path('M-31 -2Q-8 -31 13 -34Q27 -30 18 21Z',vgrad(-32,48,'#9ba4b1','#657485'),ink,3);
   path('M-18 -6Q-1 -24 10 -25Q16 -17 11 9Z','#d69891','#554250',2);
   path('M-10 -6L2 -13L0 -6L9 -13L8 1','#e7b9ac');end();end();
  }
  // Broad face, small muzzle and very full cheeks of a British Shorthair.
  const face='M-71 1C-70 -38 -43 -55 0 -55C45 -55 72 -33 72 3C81 35 42 56 0 56C-42 56 -79 36 -71 1Z';
  path(face,halo(-19,-39,112,'#bac3cd','#8793a1','#4a5666'),ink,3.3);
  for(const d of [-1,1]){
   at(0,0,d,0,1);
   for(let i=0;i<3;i++)path('M'+(7+10*i)+' -46l-3 14 8 -12','#45516344');
   path('M60 -16L48 -10L63 -11M65 -6L52 -2L66 0','#434e5a88');
   oval(31,20,35,27,halo(28,16,37,'#d0d4d8','#acb6c1','#8b9aa700'));
   for(let i=0;i<3;i++)poly([50+i*4,18,54+i*4,14],null,'#d99b98',2);
   end();
  }
  const eyes=z||blink?0:wake?.15+.6*alarm:look?.92:1;
  for(const d of [-1,1]){
   at(d*29-3,-4);
   if(eyes===0){
    path('M-14 0Q0 11 14 0',null,ink,4);
   }else{
    c.save();c.beginPath();c.ellipse(0,1,17,17*eyes,0,0,2*pi);c.clip();
    box(-18,-19,36,38,0,vgrad(-17,34,'#8a4c19','#efa233','#ffe26f'));
    const pupil=mad?-6:look?-3:-7,r=look?12:mad?6.2:8;
    oval(pupil,1,r,15,'#171726');
    oval(pupil-4,-5,4,4,'#fffcf2');oval(pupil+4,6,1.8,1.8,paper);c.restore();
    oval(0,1,17,17*eyes,null,ink,2.8);
    if(mad)poly([-17*d,-10,16*d,-24],null,ink,6);
    else if(!look)poly([-14*d,-17,13*d,-21],null,ink,3.4);
   }
   end();
  }
  at(-5,13);
  if(mad||z)oval(0,13,mad?9:4,mad?11:5,'#441e2c',ink,1.8);
  if(mad)oval(0,18,6,4,'#e48283');
  for(const d of [-1,1]){
   at(0,0,d,0,1);
   oval(13,6,16,12,halo(10,0,24,'#ecedeb','#b8c0c8','#b8c0c800'));
   path('M0 1V7Q8 18 16 8',null,ink,2.5);
   for(let i=0;i<3;i++){
    oval(20+i%2*5,1+i*4,1.4,1.4,'#616875');
    poly([32,4+6*i,55,2+10*i,85-i*4,-8+i*17],null,'#f5efdd',1.38);
   }
   end();
  }
  path('M-7 -3Q0 -6 7 -3Q9 1 0 6Q-9 1 -7 -3','#ba7378',ink,2.2);end();
  end();
  const strike=mad?Math.max(0,1-w.age*3):0;
  bell(-54,-110,strike);
  if(mad||wake) paw(-53,-166+(mad?strike*17-8:-alarm*9),-.19);
  else paw(-10,-117,.12);
  if(z){
   for(let j=0;j<3;j++){
    const f=(j/3+t*.52)%1;
    at(10+f*44+6*Math.sin(f*7),-286-f*59,1,-.13+.28*f);
    text('Z',0,0,17+f*19,paper,45,dark,4);end();
   }
  }else if(wake||!look&&!mad){
   const r=wake?25:20;
   at(0,-313,1,wake?.05*Math.sin(32*t):0);
   oval(0,0,r+3,r+3,ink);
   oval(0,0,r,r,wake?'#ffbf31':'#bf172d',paper,2);
   if(wake){
    c.beginPath();c.arc(0,0,r+4,-pi/2,pi*(1.5-2*alarm));finish(null,'#ffe092',5);
    text('!',0,3,40,ink);
   }else box(-12,-3,24,6,2,paper);
   end();
  }
  end();
 }

 function cap(head,w,still){
  at(...project(head),k/100,-roll);
  const flight=still?0:w.hat*100;
  at(-7-flight*.38,-46-flight,1,-.23-flight*.017);
  path('M-21 0L-23 -19Q-23 -25 0 -25Q23 -25 23 -19L21 0Q0 9 -21 0',
    hgrad(-22,44,'#881127','#ff3e2a','#ac0e1d','#6a0e20'),ink,2.4);
  oval(0,-20,22,4,'#d32827',gold,1.5);
  path('M-21 -4Q0 3 21 -4',null,gold,3);
  oval(1,-9,4,4,rail(-13,8),'#78211c');end();end();
 }
 function stream(w,hips,still){
  const menu=w.phase==='menu',t=still?0:w.time;
  let f=menu?.47:w.thrust;
  if(f<.035)return;
  const [x,y]=project(hips);
  at(x,y+7,k/100);c.globalAlpha=Math.min(1,3*f);
  const boosted=w.boost&&!menu;
  const cols=boosted?['#ff8732','#ffdf45','#fffab7']:['#779e3e','#c1ef54','#f2ffab'];
  // Little successive cauliflower clouds follow a downward jet.
  const length=(Y-y)*.96;
  if(boosted){
   const rainbow=['#ff5c70','#ffa436','#ffe967','#71eb88','#59d6ff','#bc99ff'];
   at(0,0,f);
   for(let i=0;i<rainbow.length;i++){
    const a=i-3;
    const pts=[];
    for(let j=0;j<2;j++)for(let n=0;n<=22;n++){
     const u=(j?22-n:n)/22;
     const wave=Math.sin(u*11-t*18)*14;
     pts.push((a+j)*(3+16*u)+u*wave,u*length*100/k);
    }
    poly(pts,rainbow[i],rainbow[i],1.2);
   }
   for(let i=0;i<14;i++){
    const a=(i/14+t*1.5)%1;
    star((i%2?1:-1)*(10+55*a),a*length*100/k,6+8*Math.sin(pi*a),paper);
   }
   end();
  }
  if(!menu){
   for(let i=0;i<8;i++){
    const u=(boosted?.8:0)+(boosted?.2:1)*((i/8+t*1.58)%1),dx=Math.sin(i*38.61+u*2)*u*57;
    const r=(9+25*u)*f;
    c.globalAlpha=Math.min(1,3*f,3*(1-u));
    oval(dx,u*length*100/k,r,r*.85,cols[0],ink,2);
    oval(dx-3,u*length*100/k-4,r*.76,r*.56,cols[1]);
   }
   c.globalAlpha=Math.min(1,3*f);
   at(0,0,f,0,f*(.9+.10*Math.sin(t*25)));
   path('M-5 -7Q-5 23 -30 69L-17 61L-2 128L13 54L24 63Q6 23 6 -7Z',cols[1],ink,2);
   path('M-4 0L-8 49L-3 43L0 89L8 33L4 39L3 0Z',cols[2]);end();
  }else{
   at(-27,16,.78,-.4);
   path('M35 -1Q6 -14 1 -32Q-20 -43 -26 -25Q-46 -22 -40 -8Q-41 10 -19 7Q-18 23 2 13Q10 6 35 -1',cols[1],ink,3);
   path('M-28 -8Q-33 -15 -19 -17Q-18 -28 -7 -25',null,cols[2],4);
   oval(-52,-23,6,6,cols[1],ink,2);end();
  }
  end();
 }
 function feedback(w,quip,still){
  const over=w.phase==='over',menu=w.phase==='menu';
  const t=still?0:w.time;
  if(menu||over||w.cat==='busted'){
   const speech=menu?'Was that you?':quip;
   const factor=Math.min(1.08,room/190);
   const by=Math.max(signY+signScale*59+29*factor,Y-313*scale);
   at(catX-7,by,factor,.04);
   const width=Math.min(183,Math.max(119,speech.length*9.7+24)),r=width/2;
   const outline='M-'+(r-16)+' -20H'+(r-16)+'Q'+r+' -20 '+r+' 0Q'+r+' 20 '+(r-16)+' 20H7L-6 34L-10 20H-'+(r-16)+'Q-'+r+' 20 -'+r+' 0Q-'+r+' -20 -'+(r-16)+' -20';
   at(0,4);path(outline,ink,ink,2);end();
   path(outline,paper,ink,2.6);
   text(speech,0,1,17,ink,width-19);end();
  }
  if(Lift.firing(w)&&w.held>.11&&w.cat==='sleep'){
   const noises=w.boost?'BRAAAAP!':['Prrrt!','Pfffft!','Toot!','Brrrrp!','Fffrrap!'][(w.nap-1)%5];
   at(X,Y-k*.72,Math.min(1,k/100),-.17+.04*Math.sin(t*18));
   text(noises,0,4,31,ink,133,ink,6);text(noises,0,0,31,w.boost?gold:'#eaff82',133,ink,5);end();
  }
 }
 function draw(w,S,info){
  if(!metric)return;
  const still=info.reduced;
  roll=info.roll;
  surface(air);
  // Brass chevrons chase the moving car. The lamps change colour on inspection.
  const playing=w.phase==='play'||w.phase==='pause';
  if(playing)for(const d of [-1,1]){
   const x=cx+room*.865*d;
   if(w.cat!=='sleep'){
    const y=Math.max(signY+84,(Y-67)*.42);
    const color=w.cat==='stir'?'#ffaa12':'#ff2019';
    oval(x,y,94,94,halo(x,y,94,color+'d9',color+'55',color+'00'));
   }
   const x1=cx+d*(room-20);
   for(let i=0;i<5;i++){
    const y=Y-112-i*25;
    const lit=w.speed>.35&&(still||i===Math.floor(w.height*3)%5);
    if(lit)oval(x1,y,25,25,halo(x1,y,25,'#ffcf51aa','#ffcf5100'));
    poly([x1-6,y+3,x1,y-4,x1+6,y+3],null,lit?'#fffaca':'#e2a74a88',3.8);
   }
  }
  const h=w.rise;
  oval(X,Y,65*k/100,9*k/100,'#2d091961');
  for(const p of [S.points.footL,S.points.footR]){
   const x=project(p.x)[0];
   oval(x,Y,17*k/100,5*k/100,'rgba(27,7,15,'+(.75-h*.54)+')');
  }
  stream(w,S.points.hips.x,still);
  // The raised collar stays behind the chin even on a sharp head tilt.
  poly([...project(S.points.neck.x),...project(S.points.head.x)],null,'#8c462d',k*.115);
  surface(art);
  marquee(w,info.record);
  cap(S.points.head.x,w,still);
  yoshi(w,still);
  feedback(w,info.quip,still);
 }
 function card(w,refresh){
  // Use a separate square camera so even a small phone can save a sharp
  // portrait. Always restore the on-screen camera after reading WebGL.
  const page=document.createElement('canvas');
  page.width=1080;page.height=1440;
  try{
   printing=true;refresh(1080);
   c=page.getContext('2d');c.lineJoin='round';
   for(const layer of [back,air,canvas,art])c.drawImage(layer,0,0);
   box(0,1080,1080,360,0,wine);
   box(0,1080,1080,10,0,rail(1080,10));
   text('H O T E L   Y O S H I    /    I N C I D E N T   R E P O R T',540,1150,31,gold);
   text('Caught '+w.caught+'×   •   '+w.clean+' clean escape'+(w.clean===1?'':'s'),540,1232,54,paper,985);
   text('Longest fart   '+w.longest.toFixed(1)+' seconds',540,1305,43,paper,965);
   text('LIFT OFF     ▲     jamescamera.github.io/face/#lift',540,1388,32,gold);
   return page;
  }finally{printing=false;refresh()}
 }
 function reset(){
  metric='';
  for(const layer of [back,air,art])layer.width=layer.height=1;
 }
 return {view,layout,draw,card,reset};
}
