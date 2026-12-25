// Strand hair, visibility lighting and refracting eyes in WebGL 2.
function renderer(canvas,model){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('Enable WebGL 2 to see Yoshi.');
  const common=`
    uniform mat3 turn,head;
    uniform vec2 scale;
    uniform vec3 centre;
    uniform float twitch,breath,flick,light;
    uniform int mode;
    float bend(vec3 p){return smoothstep(-1.42,-.66,p.y+.10*p.z);}
    // Neck, ribs, ear and tail move the sculpt without a skeleton.
    vec3 pose(vec3 p,inout vec3 n,inout vec3 d,out float w){
      w=bend(p);
      float ear=smoothstep(.62,1.02,p.y)*smoothstep(.45,.7,p.x);
      p.x+=ear*twitch*.10;p.y-=ear*twitch*.055;p.z-=ear*twitch*.05;
      p+=n*breath*.017*exp(-pow((p.y+1.75)/.62,2.))*smoothstep(-1.9,.4,p.z);
      float t=smoothstep(1.28,1.46,p.x)*smoothstep(-2.6,-2.8,p.y)*smoothstep(-1.1,.4,p.z);
      p.y+=flick*.34*t*t;p.x+=flick*.10*t*t;
      vec3 pivot=vec3(0.,-.78,-.24);
      if(w>0.){
        p=mix(p,head*(p-pivot)+pivot,w);
        n=normalize(mix(n,head*n,w));d=mix(d,head*d,w);
      }
      return p;
    }
    vec4 project(vec3 p,out vec3 q){
      q=turn*(p-centre);
      return vec4(q.xy*scale,-q.z*.12,1.-q.z*.072);
    }`;
  const lighting=`
    // Nine harmonics per point say how much of the room each direction can reach.
    float seen(vec3 l,vec4 a,vec4 b,float c){
      return clamp(3.7*(a.x*.282095+.488603*(a.y*l.y+a.z*l.z+a.w*l.x)+1.092548*(b.x*l.x*l.y+b.y*l.y*l.z+b.w*l.x*l.z)
        +b.z*.315392*(3.*l.z*l.z-1.)+c*.546274*(l.x*l.x-l.y*l.y)),0.,1.);
    }
    vec3 local(vec3 l,float w){vec3 a=l*turn;return normalize(mix(a,a*head,w));}
    vec3 keyDir(){return normalize(mix(vec3(-.62,.66,.62),vec3(.78,.50,.36),light));}
    vec3 shade(vec3 n,vec3 t,vec3 v,float w,vec4 a,vec4 b,float c,float gloss,float grain,out vec3 sheen){
      vec3 k=local(keyDir(),w),f=local(normalize(vec3(.80,.12,.62)),w),r=local(normalize(vec3(mix(.45,-.75,light),.62,-.66)),w);
      vec3 up=local(vec3(0.,1.,0.),w);
      float kv=seen(k,a,b,c),fv=seen(f,a,b,c),rv=seen(r,a,b,c),open=clamp(a.x*3.7*.42,0.,1.);
      vec3 key=mix(vec3(1.86,1.81,1.75),vec3(1.62,1.18,.80),light),fill=mix(vec3(.26,.28,.32),vec3(.07,.10,.17),light);
      vec3 rim=mix(vec3(.80,.85,.93),vec3(.34,.48,.78),light);
      vec3 room=mix(mix(vec3(.215,.20,.19),vec3(.44,.46,.50),.5+.5*dot(n,up)),mix(vec3(.030,.028,.030),vec3(.060,.075,.115),.5+.5*dot(n,up)),light);
      float wrap=.36;
      vec3 e=key*pow(kv,1.25)*max(0.,(dot(n,k)+wrap)/(1.+wrap))+fill*fv*max(0.,(dot(n,f)+wrap)/(1.+wrap));
      e+=room*open*open+rim*rv*.35*max(0.,dot(n,r)+.25);
      // Kajiya-Kay highlights run along the hair.
      float hk=dot(t,normalize(k+v)),hr=dot(t,normalize(r+v)),edge=pow(1.-abs(dot(n,v)),2.4);
      sheen=gloss*(key*kv*max(0.,dot(n,k)+.3)*.11*pow(sqrt(max(0.,1.-hk*hk)),34.)*grain
        +rim*rv*(.10*pow(sqrt(max(0.,1.-hr*hr)),12.)+.26)*edge);
      return e;
    }
    vec3 film(vec3 c){c*=mix(.80,.92,light);c=c*(1.+c*.12)/(1.+c*.42);return pow(c*1.10,vec3(1./2.2));}
    vec3 linear(vec3 c){return pow(c,vec3(2.2));}`;
  function make(vertex,fragment){
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,'#version 300 es\nprecision highp float;precision highp int;\n'+src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const loc={};
    for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
      const {name}=gl.getActiveUniform(program,i);loc[name]=gl.getUniformLocation(program,name);
    }
    return {program,loc};
  }
  const hairProgram=make(`
    layout(location=0) in vec4 root;
    layout(location=1) in vec4 normal;
    layout(location=2) in vec4 lean;
    layout(location=3) in vec4 tint;
    layout(location=4) in vec4 va;
    layout(location=5) in vec4 vb;
    layout(location=6) in float vc;
    uniform float fat,pixel;
    out vec3 C;
    ${common}${lighting}
    void main(){
      float t=gl_VertexID<2?0.:gl_VertexID<4?.52:1.,side=gl_VertexID==4?0.:float(gl_VertexID%2)*2.-1.;
      vec3 p=root.xyz*${RANGE},n=normalize(normal.xyz),d=lean.xyz;float w,len=normal.w*.4;
      p=pose(p,n,d,w);
      // Stand up from the skin, then bow over with the coat.
      vec3 mid=n*len*.24+d*len*.42,end=d*len;
      vec3 q=mix(mix(vec3(0),mid,t),mix(mid,end,t),t),T=normalize(mix(mid,end-mid,t)+1e-5);
      vec3 s;gl_Position=project(p+q,s);
      vec3 view=normalize(vec3(0.,0.,13.9)-s),vt=turn*T;
      vec2 across=normalize(vec2(-vt.y,vt.x)+1e-5);
      float width=root.w*.02*fat*(1.-.55*t);
      width=max(width,pixel*.55);
      gl_Position.xy+=across*side*width*scale;
      vec3 V=local(view,w),N0=normalize(normal.xyz),T0=normalize(mix(N0*.24+lean.xyz*.42,lean.xyz,t));
      vec3 sheen,e=shade(normalize(N0+T0*.40),T0,V,w,va,vb,vc,mix(1.,.75,tint.a),.6+.8*abs(lean.w),sheen);
      vec3 c=linear(tint.rgb);
      // Neighbours shade the root. White hair scatters light back into it.
      float depth=mix(mix(.30,.58,tint.a),1.13,smoothstep(0.,.95,t));
      c*=mix(vec3(1.),vec3(1.05,.985,.95),(1.-t)*(1.-tint.a));
      e+=vec3(.20,.195,.185)*tint.a*(1.-.92*light);
      C=film(c*e*depth+sheen*smoothstep(.1,.9,t));
    }`,`
    in vec3 C;out vec4 frag;
    void main(){frag=vec4(C,1.);}`);
  const skinProgram=make(`
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 lean;
    layout(location=3) in vec4 tint;
    layout(location=4) in vec3 coat;
    layout(location=5) in vec4 va;
    layout(location=6) in vec4 vb;
    layout(location=7) in float vc;
    out vec3 N,V,P,C,E,S;out float bald,wet;
    ${common}${lighting}
    void main(){
      vec3 p=point*${RANGE},n=normalize(normal),d=lean;float w;P=p;
      float region=floor(coat.z*255./50.+.01);
      if(mode>0&&region<4.)p+=n*coat.x*.3*.40*(1.-coat.y);
      p=pose(p,n,d,w);vec3 s;gl_Position=project(p,s);
      N=turn*n;V=normalize(vec3(0.,0.,13.9)-s);
      vec3 view=local(V,w);
      E=shade(normalize(normal),normalize(lean+1e-4),view,w,va,vb,vc,0.,1.,S);
      bald=coat.y;wet=region==1.||region==2.?1.:0.;
      C=tint.rgb;if(region!=1.&&region!=2.&&region!=3.)C=mix(tint.rgb,vec3(.90,.875,.855),smoothstep(.45,.55,tint.a));
    }`,`
    in vec3 N,V,P,C,E,S;in float bald,wet;
    uniform int mode;uniform float light;
    out vec4 frag;
    vec3 film(vec3 c){c*=mix(.80,.92,light);c=c*(1.+c*.12)/(1.+c*.42);return pow(c*1.10,vec3(1./2.2));}
    void main(){
      vec3 n=normalize(N),v=normalize(V);
      if(mode==3){frag=vec4(mix(vec3(.20,.205,.20),vec3(.93,.87,.70),light),1.);return;}
      vec3 c=mode==0?C:mode==1?vec3(.80,.755,.69):mix(vec3(.93,.915,.88),vec3(.30,.31,.31),light);
      float rim=pow(1.-max(0.,dot(n,v)),3.);
      vec3 col=pow(c,vec3(2.2))*E*(mode==0?mix(.62,1.,bald):1.);
      if(mode==1)col+=.07*rim*E;
      if(mode==0&&wet>.5){
        // Fine pebbling and a damp highlight on the nose.
        vec3 g=vec3(sin(P.x*310.+sin(P.y*270.)*2.),sin(P.y*330.+sin(P.x*250.)*2.),0.)*.10;
        vec3 h=normalize(normalize(mix(vec3(-.45,.75,.55),vec3(.7,.5,.4),light))+v);
        col+=E*(.10*pow(max(0.,dot(normalize(n+g),h)),28.)+.05*rim)*wet;
      }
      frag=vec4(film(col),1.);
    }`);
  const eyeProgram=make(`
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 color;
    out vec3 N,V,Q,W,C;
    uniform float side;uniform int kind;
    ${common}
    void main(){
      vec3 p=point,n=normal,d=vec3(0);float w;p=pose(p,n,d,w);
      vec3 s;gl_Position=project(p,s);
      N=turn*n;V=vec3(0.,0.,13.9)-s;C=color;
      // Eye space: outward, up, along the socket.
      float cy=${cos(EYE.yaw).toFixed(6)},sy=${sin(EYE.yaw).toFixed(6)};
      vec3 q=(point-vec3(side*${EYE.x},${EYE.y.toFixed(1)},${EYE.z}))/${EYE.r};
      Q=vec3(q.x*side*cy-q.z*sy,q.y,q.x*side*sy+q.z*cy);
      vec3 m=(V*turn)*head;
      W=vec3(m.x*side*cy-m.z*sy,m.y,m.x*side*sy+m.z*cy);
    }`,`
    in vec3 N,V,Q,W,C;
    uniform float side,blink,light,pupil;uniform int kind,mode;uniform vec2 gaze;
    out vec4 frag;
    vec3 film(vec3 c){c*=mix(.80,.92,light);c=c*(1.+c*.12)/(1.+c*.42);return pow(c*1.10,vec3(1./2.2));}
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
    float ring(float a,float n,float r){ // periodic in angle
      float x=(a/6.2831853+.5)*n,i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(noise(vec2(mod(i,n)*7.31,r)),noise(vec2(mod(i+1.,n)*7.31,r)),f);}
    void main(){
      vec3 n=normalize(N),v=normalize(V);
      if(mode==3){frag=vec4(mix(vec3(.20,.205,.20),vec3(.93,.87,.70),light),1.);return;}
      if(kind==4){
        vec3 k=normalize(mix(vec3(-.62,.66,.62),vec3(.78,.50,.36),light));
        float e=mix(.95,.30,light)+mix(.45,.8,light)*max(0.,dot(n,k));
        vec3 c=mode==0?C:mode==1?vec3(.80,.755,.69):vec3(.7);
        frag=vec4(film(pow(c,vec3(2.2))*e*mix(vec3(1.),vec3(1.,.88,.74),light)),1.);return;
      }
      if(mode>0){
        vec3 c=mode==1?vec3(.80,.755,.69):mix(vec3(.93,.915,.88),vec3(.30,.31,.31),light);
        frag=vec4(film(pow(c,vec3(2.2))*(.55+.95*max(0.,dot(n,normalize(vec3(mix(-.62,.78,light),.66,.62)))))),1.);return;
      }
      vec3 q=normalize(Q),w=normalize(W);float R=${EYE.r};
      vec2 lid=q.xy*R;
      // Upper lid travels most of the way; the lower one lifts to meet it.
      float fall=mix(.17,-.068+.9*lid.x*lid.x,blink)-.35*lid.x*lid.x*(1.-blink);
      float rise=mix(-.20,-.060+.9*lid.x*lid.x,blink);
      float shut=max(lid.y-fall,rise-lid.y);
      // Bend the view through the cornea onto a flat iris.
      vec3 axis=normalize(vec3(-.12+gaze.x*side,gaze.y+.01,1.));
      vec3 bent=refract(-w,q,.735);
      float depth=.76,t=(depth-dot(q,axis))/min(-.05,dot(bent,axis));
      vec3 hit=q+bent*max(0.,t)-axis*depth;
      vec3 ax=normalize(cross(vec3(0,1,0),axis)),ay=cross(axis,ax);
      vec2 i=vec2(dot(hit,ax),dot(hit,ay))/.655;
      float r=length(i),a=atan(i.y,i.x);
      vec2 o=vec2(i.x/mix(.27,.56,pupil),i.y/mix(.52,.66,pupil));
      float slit=length(vec2(o.x*(1.+.20*(1.-pupil)*o.y*o.y),o.y));
      float fibre=ring(a,90.,r*2.5)*.55+ring(a,41.,r*4.+9.)*.45,cloud=ring(a,9.,r*3.+30.);
      vec3 olive=vec3(.40,.395,.26),gold=vec3(.545,.455,.285),amber=vec3(.585,.415,.26);
      vec3 iris=mix(olive,gold,smoothstep(.25,.62,r+.10*cloud));
      iris=mix(iris,amber,smoothstep(.55,.98,r+.12*cloud));
      iris*=.84+.30*fibre;
      iris*=1.-.62*smoothstep(.84,1.0,r);
      vec3 c=pow(iris,vec3(2.2));
      // Light entering from above gathers in the lower iris.
      vec2 key=mix(vec2(-.5,.75),vec2(.75,.5),light)*vec2(side,1.);
      c*=.72+.62*smoothstep(.75,-.95,dot(i,key));
      float soft=fwidth(slit)+.03;
      c=mix(vec3(.0035,.004,.005),c,smoothstep(1.-soft,1.+soft,slit));
      vec3 white=pow(mix(vec3(.60,.52,.51),vec3(.74,.70,.73),smoothstep(-.3,-.70,q.x)),vec3(2.2));
      float limb=smoothstep(.97,1.07,r);
      c=mix(c,mix(vec3(.020,.013,.011),white,smoothstep(1.06,1.20,r)),limb);
      // The brow and lids shade the ball.
      float brow=smoothstep(.150,-.03,lid.y)*smoothstep(.185,.10,length(lid*vec2(.95,1.1)));
      c*=mix(.20,1.,brow)*mix(1.45,.62,light);
      // A tall window, its glazing bar and the dim room around it.
      vec3 m=reflect(-v,n);
      vec2 p=m.xy/max(.12,m.z)-mix(vec2(-.52,.86),vec2(.80,.62),light);
      p.y+=p.x*.15;
      vec2 b=abs(p)-vec2(.27,.34);
      float pane=smoothstep(.05,-.03,max(b.x,b.y))*(1.-.55*smoothstep(.035,.012,abs(p.x-.02)))*step(.0,m.z);
      vec3 sky=mix(vec3(.70,.84,1.05),vec3(1.05,.80,.52),light)*mix(1.,.62,light);
      float f=.03+.5*pow(1.-max(0.,dot(n,v)),4.);
      c+=sky*(pane*.92*(.72+.4*smoothstep(-.4,.4,p.y))*brow+f*.35*smoothstep(-.3,.8,m.y));
      // Wet line where the lower lid meets the ball.
      c+=sky*.10*smoothstep(.02,.0,abs(length(vec2(lid.x/1.09,lid.y))-.133))*smoothstep(-.02,-.08,lid.y);
      if(shut>-.004){
        float hair=noise(vec2(lid.x*620.,lid.y*90.+lid.x*60.));
        vec3 skin=pow(vec3(.60,.56,.54)*(.80+.34*hair),vec3(2.2))*(.75+.75*max(0.,dot(n,normalize(vec3(mix(-.62,.78,light),.66,.62)))))*mix(1.,.45,light);
        skin=mix(vec3(.030,.021,.020),skin,smoothstep(.0,.020,shut));
        c=mix(c,skin,smoothstep(-.004,.0,shut));
      }
      frag=vec4(film(c),1.);
    }`);
  const floorProgram=make(`
    out vec2 G,S;${common}
    void main(){
      G=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
      vec3 s;gl_Position=project(vec3(G.x*3.1+.15,-3.33,G.y*3.1-.55),s);S=gl_Position.xy;
    }`,`
    in vec2 G,S;uniform float light,strength;out vec4 frag;
    void main(){
      vec2 p=G*3.1;
      float body=exp(-pow(length(p/vec2(1.62,1.68)),4.)*.9),tail=exp(-pow(length((p-vec2(1.35,.05))/vec2(.62,1.25)),4.)*.9);
      float paws=exp(-pow(length((p-vec2(-.15,1.22))/vec2(.86,.52)),4.)*.9),wide=exp(-dot(p,p)*.42);
      float a=strength*(max(body,max(tail,paws))*.30+wide*.18)*smoothstep(1.,.55,length(G));
      a*=smoothstep(1.,.84,-S.y)*smoothstep(1.,.86,abs(S.x));
      frag=vec4(vec3(.10,.085,.075)*a*(1.-light),a);
    }`);

  const buffer=(target,data)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b};
  function layout(stride,fields,divisor=0){
    fields.forEach(([size,type,offset],i)=>{
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,type,type!==gl.FLOAT,stride,offset);
      if(divisor)gl.vertexAttribDivisor(i,divisor);
    });
  }
  const vao=fn=>{const v=gl.createVertexArray();gl.bindVertexArray(v);fn();gl.bindVertexArray(null);return v};
  const {BYTE,UNSIGNED_BYTE,SHORT,FLOAT,ARRAY_BUFFER,ELEMENT_ARRAY_BUFFER}=gl;
  const bodyLayout=()=>layout(STRIDE,[[3,SHORT,0],[3,BYTE,6],[3,BYTE,9],[4,UNSIGNED_BYTE,12],[3,UNSIGNED_BYTE,16],[4,BYTE,19],[4,BYTE,23],[1,BYTE,27]]);
  const bodyData=buffer(ARRAY_BUFFER,model.body.data);
  const body=vao(()=>{gl.bindBuffer(ARRAY_BUFFER,bodyData);bodyLayout();buffer(ELEMENT_ARRAY_BUFFER,model.body.I)});
  const wire=vao(()=>{gl.bindBuffer(ARRAY_BUFFER,bodyData);bodyLayout();buffer(ELEMENT_ARRAY_BUFFER,model.body.lines)});
  const hair=vao(()=>{buffer(ARRAY_BUFFER,model.hair.data);
    layout(HAIR,[[4,SHORT,0],[4,BYTE,8],[4,BYTE,12],[4,UNSIGNED_BYTE,16],[4,BYTE,20],[4,BYTE,24],[1,BYTE,28]],1)});
  const solids=[...model.eyes,model.whiskers].map((m,i)=>({kind:m.kind,side:i?1:-1,size:m.I.length,
    vao:vao(()=>{buffer(ARRAY_BUFFER,m.V);layout(36,[[3,FLOAT,0],[3,FLOAT,12],[3,FLOAT,24]]);buffer(ELEMENT_ARRAY_BUFFER,m.I)})}));
  const empty=gl.createVertexArray();
  gl.enable(gl.DEPTH_TEST);

  const times=(a,b)=>a.map((_,i)=>[0,1,2].reduce((s,k)=>s+a[(i%3)+k*3]*b[(i/3|0)*3+k],0)); // column-major
  function rotation(yaw,pitch,roll){
    const c=cos,s=sin;
    return times([c(roll),s(roll),0,-s(roll),c(roll),0,0,0,1],times([1,0,0,0,c(pitch),s(pitch),0,-s(pitch),c(pitch)],[c(yaw),0,-s(yaw),0,1,0,s(yaw),0,c(yaw)]));
  }
  return ({yaw=0,pitch=0,roll=0,zoom=1,face=0,blink=0,mode=0,light=0,gaze=[0,0],twitch=0,look=[0,0,0],breath=0,flick=0,pupil=.58,detail=1}={})=>{
    const {width:w,height:h}=canvas;
    gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    // Fit the seated cat or his face; zooming in drifts towards the eyes.
    const full=min(w/4.3,h/5.2),near=min(w/2.35,h/2.62),size=full*pow(near/full,face)*zoom;
    const aim=max(face,smooth(1.05,2.1,zoom)),turn=rotation(yaw,pitch,roll),head=rotation(...look);
    const use=({program,loc})=>{
      gl.useProgram(program);
      gl.uniformMatrix3fv(loc.turn,false,turn);gl.uniformMatrix3fv(loc.head,false,head);
      gl.uniform2f(loc.scale,2*size/w,2*size/h);
      gl.uniform3f(loc.centre,.12*(1-aim)*cos(yaw),mix(-1.20,-.0,aim),mix(-.45,-.05,aim));
      for(const [k,v] of Object.entries({twitch,breath,flick,light,blink,pupil,fat:sqrt(1/detail),pixel:1/size}))if(loc[k])gl.uniform1f(loc[k],v);
      if(loc.gaze)gl.uniform2fv(loc.gaze,gaze);
      if(loc.mode)gl.uniform1i(loc.mode,mode);
      return loc;
    };
    const below=smooth(-.10,.10,pitch+.03);
    if(below>0){
      const loc=use(floorProgram);gl.uniform1f(loc.strength,below*(light?1.5:1));
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    if(mode===2){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)}
    let loc=use(skinProgram);
    gl.bindVertexArray(body);gl.drawElements(gl.TRIANGLES,model.body.I.length,gl.UNSIGNED_INT,0);
    if(mode===2){
      gl.disable(gl.POLYGON_OFFSET_FILL);gl.uniform1i(loc.mode,3);
      gl.bindVertexArray(wire);gl.drawElements(gl.LINES,model.body.lines.length,gl.UNSIGNED_INT,0);
    }
    loc=use(eyeProgram);
    for(const o of solids){
      gl.uniform1f(loc.side,o.side);gl.uniform1i(loc.kind,o.kind);
      gl.bindVertexArray(o.vao);gl.drawElements(gl.TRIANGLES,o.size,gl.UNSIGNED_INT,0);
    }
    if(!mode){
      use(hairProgram);gl.bindVertexArray(hair);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,5,Math.floor(model.hair.count*detail));
    }
    gl.bindVertexArray(null);
  };
}
