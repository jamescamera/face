const faceMarks={"lidL":[566,605,1274,1275,1276,1156,1157,1158,1159,1160,1163,1171,1168,1167,1293],"lowerL":[566,562,1045,1018,1019,1020,1021,1022,1023,1024,1025,1026,1027,433,1293],"browL":[981,986,989,1439,967,966,968,1528,1526,1525,1450,1449,1451,1467,1508],"earL":[2929,2630,2428,4453,5040,2824,2826,4365,4384,5055,4984,4402],"irisL":[12738,12739,12740,12745,12746,12751,12752,12757,12758,12763,12764,12769,12770,12775,12776,12781,12782,12787,12788,12795,12796,12799,12800,12805,12806,12807,12808,12809,12810,12811,12812,12813,12814,12815,12816,12817,12818,12819,12820,12821,12822,12823,12824,12825,12826,12827,12828,12829,12830,12831,12832,12833,12834,12835,12836,12837,12838,12839,12840,12841,12842,12843,12844,12845,12846,12847,12848,12849,12850,12851,12852,12853,12854,12855,12856,12857,12858,12859,12902,12903,12904,12905,12906,12907,12908,12909,12910,12911,12912,12913,12914,12915,12916,12917,12918,12919,12944,12945,12946,12947,12948,12949,12950,12951,12952,12953,12954,12955,12956,12957,12958,12959,12960,12961,12962,12963,12964,12965,12966,12967],"lidR":[6722,6761,7430,7431,7432,7312,7313,7314,7315,7316,7319,7327,7324,7323,7449],"lowerR":[6721,7200,7201,7174,7175,12288,12289,12290,12291,12292,7180,7181,7457,7455,7456],"browR":[7137,7142,7145,7148,7123,7122,7124,7684,7682,7681,7686,7608,7607,7623,7664],"earR":[9085,9089,8584,10609,11196,8980,8982,10521,9867,10591,11140,10604],"irisR":[13123,13124,13125,13130,13131,13136,13137,13142,13143,13148,13149,13154,13155,13160,13161,13166,13167,13172,13173,13180,13181,13184,13185,13190,13191,13192,13193,13194,13195,13196,13197,13198,13199,13200,13201,13202,13203,13204,13205,13206,13207,13208,13209,13210,13211,13212,13213,13214,13215,13216,13217,13218,13219,13220,13221,13222,13223,13224,13225,13226,13227,13228,13229,13230,13231,13232,13233,13234,13235,13236,13237,13238,13239,13240,13241,13242,13243,13244,13287,13288,13289,13290,13291,13292,13293,13294,13295,13296,13297,13298,13299,13300,13301,13302,13303,13304,13329,13330,13331,13332,13333,13334,13335,13336,13337,13338,13339,13340,13341,13342,13343,13344,13345,13346,13347,13348,13349,13350,13351,13352],"nose":[12377,12381,12389,12372,12368,12373,12348,12351,12352],"nostril":[6629,9788,8129,10185,7852,7855,12349,1699,1692,3338,1973,3632],"top":[10848,10847,10751,10750,10765,10764,10763,10706,10703,12339,4547,4550,4607,4608,4594,4595,4691,4692],"upper":[10723,10776,10793,10821,10813,10806,10796,10801,10740,12343,4584,4645,4640,4650,4657,4665,4637,4627,4567],"bottom":[10761,10759,10758,10755,10753,10745,10693,10692,10714,12325,4558,4536,4588,4589,4597,4598,4602,4603,4725],"under":[10880,10881,10868,10870,10844,10845,10831,10830,10735,12340,4579,4674,4675,4689,4688,4687,4712,4708,4724],"chin":[12314,12407]};

// Landmark indices refer to the fitted GNM mesh. Use the same posed positions,
// camera and projection as the WebGL renderer, including manual expression edits.
function drawMarks(target,rig,w,h,z,zoom,shift,pan,tilt){
 const ctx=target.getContext('2d'),p=rig.pos;
 if(target.width!==w||target.height!==h){target.width=w;target.height=h}
 const c=Math.cos(pan),s=Math.sin(pan),d=Math.sin(tilt),f=Math.cos(tilt);
 function project(i){
  const x=p[3*i],y=p[3*i+1]-.023,q=p[3*i+2],b=c*q-s*x;
  const k=.5*z*zoom/(.71-d*y-f*b);
  return [w/2+k*(c*x+s*q),h/2-k*(f*y-d*b+.023+shift)];
 }
 const pts=name=>faceMarks[name].map(project);
 const unit=Math.max(.55,z*zoom/1600);
 ctx.fillStyle='#050505';ctx.fillRect(0,0,w,h);
 function path(a){
  ctx.beginPath();
  for(const [x,y] of a)ctx.lineTo(x,y);
 }
 function trace(a,color,width,radius=0){
  ctx.strokeStyle=ctx.fillStyle=color;
  if(width){path(a);ctx.lineWidth=width*unit;ctx.stroke()}
  if(radius)for(const [x,y] of a){
   ctx.beginPath();ctx.arc(x,y,radius*unit,0,Math.PI*2);ctx.fill();
  }
 }
 function strip(a,b,col){
  path(a.concat([...b].reverse()));ctx.fillStyle=col;ctx.fill();
  trace(a,col,2,1.9);trace(b,col,2,1.9);
 }
 ctx.lineJoin=ctx.lineCap='round';
 for(const side of ['L','R']){
  const left=side==='L';
  const up=pts('lid'+side),down=pts('lower'+side);
  ctx.save();path(up.concat([...down].reverse()));ctx.clip();
  ctx.fillStyle=left?'#8fba55':'#5f81b0';ctx.fillRect(0,0,w,h);
  const iris=pts('iris'+side);
  const x=iris.reduce((sum,v)=>sum+v[0],0)/iris.length;
  const y=iris.reduce((sum,v)=>sum+v[1],0)/iris.length;
  trace([[x,y]],'#19112f',0,7);trace(iris,'#ffb251',0,.82);
  trace([[x,y]],'#fc376c',0,2.4);ctx.restore();
  trace(up,left?'#e3528b':'#9877ed',2.2,1.65);
  trace(down,left?'#b4e46a':'#5de4f2',1,1.3);
  trace(pts('brow'+side),'#f4f3ef',6,3.3);
  trace(pts('ear'+side),left?'#ffe440':'#29dcef',1.25,2.3);
 }
 trace(pts('nose'),'#e5e3de',1.4,1.95);
 trace(pts('nostril'),'#0aa75c',6,3.6);
 strip(pts('top'),pts('upper'),'#ef3c32');
 strip(pts('under'),pts('bottom'),'#ff7063');
 trace(pts('upper'),'#62dbee',1.3,1.25);
 trace(pts('chin'),'#efefed',0,2.6);
}

// A repeatable four-second drum and bass phrase for trying the rig offline.
function demoGroove(ac){
 const rate=ac.sampleRate,b=ac.createBuffer(1,4*rate,rate),out=b.getChannelData(0);
 let seed=327;
 for(let i=0;i<out.length;i++){
  const t=i/rate,k=Math.floor(t*4),u=t-k/4,v=t%1,h=t%.125;
  const noise=2*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-1;
  const kick=v>=.75&&Math.floor(t)%2?v-.75:v;
  const bass=.61*Math.sin(6.283*(54*kick+2.9*(1-Math.exp(-kick*55))))*Math.exp(-14*kick);
  const snare=v<.5?0:Math.exp(-23*(v-.5))*(.36*noise+.22*Math.sin(1170*v));
  const hat=noise*Math.exp(-93*h)*(u<.125?.085:.16);
  const note=[196,0,294,247,0,220,165,0,196,392,0,247,330,294,247,0][k];
  const a=6.283*note*u;
  out[i]=(bass+snare+hat+.16*(Math.sin(a)+.68*Math.sin(3*a)+.35*Math.sin(5*a))*Math.exp(-12*u))*Math.min(1,(4-t)*100);
 }
 return b;
}
function wavClip(buffer){
 const samples=buffer.getChannelData(0),len=samples.length*2;
 const bytes=new ArrayBuffer(44+len),v=new DataView(bytes);
 const str=(i,s)=>[...s].forEach((ch,j)=>v.setUint8(i+j,ch.charCodeAt(0)));
 str(0,'RIFF');v.setUint32(4,len+36,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,buffer.sampleRate,true);
 v.setUint32(28,buffer.sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 str(36,'data');v.setUint32(40,len,true);
 for(let i=0;i<samples.length;i++)v.setInt16(44+2*i,Math.round(32767*Math.max(-1,Math.min(1,samples[i]))),true);
 return new Blob([bytes],{type:'audio/wav'});
}
