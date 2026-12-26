// Strand hair, visibility lighting and refracting eyes in WebGL 2.
function renderer(canvas,model){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('Enable WebGL 2 to see Yoshi.');
  const common=`
    uniform mat3 turn,head;
    uniform vec2 scale;
    uniform vec3 centre;
    uniform float twitch,breath,flick,light,blink;
    uniform int mode;
    // Move the actual lid margins over the eye, carrying the neighbouring
    // coat with them. Follow the spherical surface to avoid sinking through it.
    vec3 closeLids(vec3 p){
      if(blink<=0.||p.z<.51||abs(p.y)>.36)return p;
      vec2 delta=vec2(abs(p.x)-${EYE.x},p.z-${EYE.z});
      vec2 axis=vec2(${sin(EYE.yaw).toFixed(6)},${cos(EYE.yaw).toFixed(6)});
      float h=dot(delta,vec2(axis.y,-axis.x)),f=dot(delta,axis);
      if(f<=.035||abs(h)>.348)return p;
      float y=p.y-.115*h+.003;
      float mask=(1.-smoothstep(.935,2.02,length(vec2(h/.151,y/.128))))*smoothstep(.035,.127,f);
      float seam=-.022+.78*h*h;
      // Leave a small strip of dark lash line between the two folds.
      seam+=.0045*sign(y);
      float moved=mix(p.y,seam,blink*mask);
      float r2=dot(delta,delta)+p.y*p.y-h*h;
      float push=sqrt(max(0.,r2-moved*moved))-f;
      p.x+=sign(p.x)*axis.x*push;p.z+=axis.y*push;p.y=moved;
      return p;
    }
    float bend(vec3 p){return smoothstep(-1.42,-.66,p.y+.10*p.z);}
    // Neck, ribs, ear and tail move the sculpt without a skeleton.
    vec3 pose(vec3 p,inout vec3 n,inout vec3 d,out float w){
      w=bend(p);
      float ear=smoothstep(.62,1.02,p.y)*smoothstep(.45,.7,p.x);
      p.x+=ear*twitch*.10;p.y-=ear*twitch*.055;p.z-=ear*twitch*.05;
      float chest=(p.y+1.75)/.62;
      p+=n*breath*.017*exp(-chest*chest)*smoothstep(-1.9,.4,p.z);
      float t=smoothstep(.79,.90,p.x)*(1.-smoothstep(-3.07,-2.90,p.y))*smoothstep(-.53,.84,p.z)*smoothstep(1.36,1.61,p.x+p.z*.68);
      p.y+=flick*.27*t*t;p.x+=flick*.055*t*t;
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
    vec3 keyDir(){return normalize(mix(vec3(-.77,.62,.47),vec3(.78,.50,.36),light));}
    vec3 shade(vec3 n,vec3 t,vec3 v,float w,vec4 a,vec4 b,float c,float gloss,float grain,out vec3 sheen){
      vec3 k=local(keyDir(),w),f=local(normalize(vec3(.80,.12,.62)),w),r=local(normalize(vec3(mix(.45,-.75,light),.62,-.66)),w);
      vec3 up=local(vec3(0.,1.,0.),w);
      float kv=seen(k,a,b,c),fv=seen(f,a,b,c),rv=seen(r,a,b,c),open=clamp(a.x*3.7*.42,0.,1.);
      vec3 key=mix(vec3(2.18,2.115,2.015),vec3(1.62,1.18,.80),light),fill=mix(vec3(.17,.206,.262),vec3(.07,.10,.17),light);
      vec3 rim=mix(vec3(1.10,1.18,1.27),vec3(.34,.48,.78),light);
      vec3 room=mix(mix(vec3(.16,.141,.13),vec3(.395,.414,.47),.5+.5*dot(n,up)),mix(vec3(.030,.028,.030),vec3(.060,.075,.115),.5+.5*dot(n,up)),light);
      float wrap=.32;
      vec3 e=key*pow(kv,1.25)*max(0.,(dot(n,k)+wrap)/(1.+wrap))+fill*fv*max(0.,(dot(n,f)+wrap)/(1.+wrap));
      e+=room*open*open+rim*rv*.54*max(0.,dot(n,r)+.25);
      // Kajiya-Kay highlights run along the hair.
      float hk=dot(t,normalize(k+v)),hr=dot(t,normalize(r+v)),edge=pow(max(0.,1.-abs(dot(n,v))),2.1);
      sheen=gloss*(key*kv*max(0.,dot(n,k)+.3)*.075*pow(sqrt(max(0.,1.-hk*hk)),34.)*grain
        +rim*rv*(.10*pow(sqrt(max(0.,1.-hr*hr)),12.)+.285)*edge);
      return e;
    }
    vec3 film(vec3 c){c*=mix(.81,.92,light);c=c*(1.+c*.098)/(1.+c*.48);return pow(max(c*1.10,vec3(0.)),vec3(1./2.2));}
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
      p=pose(closeLids(p),n,d,w);
      // Stand up from the skin, then bow over with the coat.
      vec3 mid=n*len*.24+d*len*.42,end=d*len;
      vec3 q=mix(mix(vec3(0),mid,t),mix(mid,end,t),t),T=normalize(mix(mid,end-mid,t)+1e-5);
      vec3 s;q.y=max(q.y,-3.496-p.y);gl_Position=project(p+q,s);
      vec3 view=normalize(vec3(0.,0.,13.9)-s),vt=turn*T;
      vec2 across=normalize(vec2(-vt.y,vt.x)+1e-5);
      float width=root.w*.02*fat*(1.-.79*t);
      width=max(width,pixel*(.45-.17*t));
      gl_Position.xy+=across*side*width*scale;
      vec3 V=local(view,w),N0=normalize(normal.xyz),T0=normalize(mix(N0*.24+lean.xyz*.42,lean.xyz,t));
      vec3 sheen,e=shade(normalize(N0+T0*.285),T0,V,w,va,vb,vc,mix(1.,.75,tint.a),.6+.8*abs(lean.w),sheen);
      vec3 c=linear(tint.rgb);
      // Neighbours shade the root. White hair scatters light back into it.
      float depth=mix(mix(.38,.57,tint.a),1.18,smoothstep(0.,.95,t));
      c*=mix(vec3(1.),vec3(1.05,.985,.95),(1.-t)*(1.-tint.a));
      e+=vec3(.115,.118,.124)*tint.a*(1.-.92*light);
      if(blink>.0&&p.z>.52){
        vec2 lid=vec2(abs(p.x)-.39,p.y+.02);
        e*=1.-blink*.52*(1.-smoothstep(.0,.16,length(lid*vec2(.68,1.42))));
      }
      float contact=mix(.29,1.,smoothstep(-3.51,-3.325,p.y+q.y));
      C=film((c*e*depth+sheen*smoothstep(.05,.86,t))*contact);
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
      p=pose(closeLids(p),n,d,w);vec3 s;gl_Position=project(p,s);
      N=turn*n;V=normalize(vec3(0.,0.,13.9)-s);
      vec3 view=local(V,w);
      E=shade(normalize(normal),normalize(lean+1e-4),view,w,va,vb,vc,0.,1.,S);
      if(blink>.0&&P.z>.54){
        float h=abs(P.x)-.392;
        float lid=1.-smoothstep(.137,.175,length(vec2(h,(P.y-.115*h)*1.1)));
        E*=1.-.80*blink*lid;
      }
      bald=coat.y;wet=region==1.||region==2.?1.:0.;
      C=tint.rgb;if(region!=1.&&region!=2.&&region!=3.)C=mix(tint.rgb,vec3(.90,.875,.855),smoothstep(.45,.55,tint.a));
    }`,`
    in vec3 N,V,P,C,E,S;in float bald,wet;
    uniform int mode;uniform float light;
    float nap(vec2 p){
      vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
      vec4 h=fract(vec4(i.x+vec4(0.,1.,0.,1.))*.1031+(i.y+vec4(0.,0.,1.,1.))*.11369);
      h=fract((h+19.19)*h*71.53);
      return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
    }
    out vec4 frag;
    vec3 film(vec3 c){c*=mix(.81,.92,light);c=c*(1.+c*.098)/(1.+c*.48);return pow(max(c*1.10,vec3(0.)),vec3(1./2.2));}
    void main(){
      vec3 n=normalize(N),v=normalize(V);
      if(mode==3){frag=vec4(mix(vec3(.20,.205,.20),vec3(.93,.87,.70),light),1.);return;}
      vec3 c=mode==0?C:mode==1?vec3(.80,.755,.69):mix(vec3(.93,.915,.88),vec3(.30,.31,.31),light);
      float rim=pow(1.-max(0.,dot(n,v)),3.);
      vec3 col=pow(c,vec3(2.2))*E*(mode==0?mix(.675,1.,bald):1.);
      if(mode==1)col+=.07*rim*E;
      col*=mix(.26,1.,smoothstep(-3.505,-3.31,P.y));
      if(mode==0&&bald<1.){
        // Directional down under the longer strands, especially around the eyes.
        vec2 uv=vec2(P.x+.28*P.z,P.y);
        float grain=nap(uv*vec2(482.,91.)+vec2(60.*P.y,0.))-.5;
        col*=1.+grain*.43*(1.-bald);
      }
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
    uniform float side,pixel;uniform int kind;
    ${common}
    void main(){
      vec3 p=point,n=normal,d=vec3(0);float w;p=pose(p,n,d,w);
      vec3 s;gl_Position=project(p,s);
      N=turn*n;V=vec3(0.,0.,13.9)-s;C=color;
      if(kind==4){
        vec2 tangent=N.xy*gl_Position.w+s.xy*.072*N.z;
        vec2 perp=normalize(vec2(-tangent.y,tangent.x)+1e-6);
        float radius=color.x/(pixel*gl_Position.w);
        float extent=radius+.83;
        gl_Position.xy+=color.y*perp*extent*pixel*gl_Position.w*scale;
        C=vec3(radius,extent*color.y,color.z);Q=W=vec3(0.);
        return;
      }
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
    vec3 film(vec3 c){c*=mix(.81,.92,light);c=c*(1.+c*.098)/(1.+c*.48);return pow(max(c*1.10,vec3(0.)),vec3(1./2.2));}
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
        float r=max(.08,C.x),d=abs(C.y),a=(1.-smoothstep(max(0.,r-.54),r+.78,d))*min(1.,2.24*r);
        vec3 col=mix(vec3(.987,.98,.96),vec3(.89,.83,.766),light);
        if(mode>0)col=vec3(.84,.80,.75);
        a*=1.-smoothstep(.82,1.,C.z);
        frag=vec4(col*a,a);return;
      }
      if(mode>0){
        vec3 c=mode==1?vec3(.80,.755,.69):mix(vec3(.93,.915,.88),vec3(.30,.31,.31),light);
        frag=vec4(film(pow(c,vec3(2.2))*(.55+.95*max(0.,dot(n,normalize(vec3(mix(-.62,.78,light),.66,.62)))))),1.);return;
      }
      vec3 q=normalize(Q),w=normalize(W);float R=${EYE.r};
      vec2 lid=q.xy*R;
      // Upper lid travels most of the way; the lower one lifts to meet it.
      float fall=mix(.188,-.022+.78*lid.x*lid.x,blink);
      float rise=mix(-.174,-.022+.78*lid.x*lid.x,blink);
      float shut=max(lid.y-fall,rise-lid.y);
      // Bend the view through the cornea onto a flat iris.
      vec3 axis=normalize(vec3(-.163+gaze.x*side,gaze.y+.028,1.));
      vec3 bent=refract(-w,q,.735);
      float depth=.76,t=(depth-dot(q,axis))/min(-.05,dot(bent,axis));
      vec3 hit=q+bent*max(0.,t)-axis*depth;
      vec3 ax=normalize(cross(vec3(0,1,0),axis)),ay=cross(axis,ax);
      vec2 i=vec2(dot(hit,ax),dot(hit,ay))/.655;
      float r=length(i),a=atan(i.y,i.x);
      vec2 o=vec2(i.x/mix(.114,.66,pupil),i.y/mix(.435,.690,pupil));
      float slit=length(vec2(o.x*(1.+.78*(1.-pupil)*o.y*o.y),o.y));
      float fibre=ring(a,90.,r*2.5)*.55+ring(a,41.,r*4.+9.)*.45,cloud=ring(a,9.,r*3.+30.);
      vec3 olive=vec3(.344,.383,.193),gold=vec3(.521,.455,.302),amber=vec3(.594,.414,.253);
      vec3 iris=mix(olive,gold,smoothstep(.25,.62,r+.10*cloud));
      iris=mix(iris,amber,smoothstep(.55,.98,r+.12*cloud));
      iris*=.69+.42*fibre+.18*cloud+.095*(ring(a,183.,r*6.)-.5);
      iris+=vec3(.054,.046,.016)*(1.-smoothstep(.0,.12,abs(r-.60+.09*cloud)));
      iris*=1.-.62*smoothstep(.84,1.0,r);
      vec3 c=pow(iris,vec3(2.2));
      // Light entering from above gathers in the lower iris.
      vec2 key=mix(vec2(-.5,.75),vec2(.75,.5),light)*vec2(side,1.);
      c*=.54+.99*(1.-smoothstep(-.95,.75,dot(i,key)));
      float soft=fwidth(slit)+.03;
      c=mix(vec3(.0009,.0012,.0018),c,smoothstep(1.-soft,1.+soft,slit));
      vec3 white=pow(mix(vec3(.60,.52,.51),vec3(.74,.70,.73),(1.-smoothstep(-.70,-.3,q.x))),vec3(2.2));
      float limb=smoothstep(.97,1.07,r);
      c=mix(c,mix(vec3(.020,.013,.011),white,smoothstep(1.06,1.20,r)),limb);
      // The brow and lids shade the ball.
      float brow=(1.-smoothstep(fall-.157,fall+.005,lid.y))*(1.-smoothstep(.097,.178,length(lid*vec2(.95,1.1))));
      c*=mix(.18,1.,brow)*mix(1.29,.62,light);
      // A tall window, its glazing bar and the dim room around it.
      vec3 m=reflect(-v,n);
      vec2 p=m.xy/max(.12,m.z)-mix(vec2(-.53,.76),vec2(.80,.62),light);
      p.y+=p.x*.15;
      vec2 b=abs(p)-vec2(.357,.327);
      float pane=(1.-smoothstep(-.035,.075,max(b.x,b.y)))*(.73+.27*smoothstep(.01,.045,abs(p.x-.12)))*step(.0,m.z);
      vec3 sky=mix(vec3(.70,.84,1.05),vec3(1.05,.80,.52),light)*mix(1.,.62,light);
      float f=.03+.5*pow(1.-max(0.,dot(n,v)),4.);
      float horizon=smoothstep(.005,.24,m.y+.08*m.x);
      float glint=exp(-dot(p+vec2(.222,-.18),p+vec2(.222,-.18))*61.)*step(.0,m.z);
      c+=sky*((pane*(.51+.46*smoothstep(-.38,.32,p.y))+glint*2.2)*(.337+.62*brow)
        +f*(.28+.51*horizon)*horizon+.016*horizon*max(0.,m.z));
      // Wet line where the lower lid meets the ball.
      c+=sky*.155*(1.-smoothstep(.0,.008,abs(length(vec2(lid.x/1.13,lid.y-.115*lid.x))-.126)))*(1.-smoothstep(-.092,-.04,lid.y));
      if(shut>-.004&&blink>.0){
        float hair=noise(vec2(lid.x*620.,lid.y*90.+lid.x*60.));
        vec3 skin=pow(vec3(.60,.56,.54)*(.80+.34*hair),vec3(2.2))*(.75+.75*max(0.,dot(n,normalize(vec3(mix(-.62,.78,light),.66,.62)))))*mix(1.,.45,light);
        skin=mix(vec3(.030,.021,.020),skin,smoothstep(.0,.020,shut));
        c=mix(c,skin,smoothstep(-.004,.0,shut));
      }
      frag=vec4(film(c),1.);
    }`);
  // Soft contact on the same plane that clips the paws. The long penumbra
  // follows the softbox, while the small shadows turn with each foot.
  const floorProgram=make(`
    out vec2 ground;
    out vec3 clip; ${common}
    void main(){
      ground=(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.)*6.;
      vec3 s;gl_Position=project(vec3(ground.x,-3.498,ground.y),s);clip=gl_Position.xyw;
    }`,`
    in vec2 ground;
    in vec3 clip;
    uniform mat3 turn;
    uniform float light,strength,flick;
    out vec4 frag;
    float oval(vec2 p,vec2 radius){p/=radius;return exp(-dot(p,p));}
    float tube(vec2 p,vec2 a,vec2 b){
      vec2 u=b-a,q=p-a;
      return length(q-u*clamp(dot(q,u)/dot(u,u),0.,1.));
    }
    void main(){
      vec2 p=ground;
      vec2 dir=(vec3(mix(.86,-.92,light),0.,-.54)*turn).xz;
      vec2 q=p+vec2(0.,.64),h=vec2(abs(p.x),p.y);
      float penumbra=.14*oval(q-dir*1.22,vec2(2.45,1.93))+.17*oval(q-dir*.53,vec2(1.66,1.38));
      float seat=.43*oval(q+vec2(0.,.29),vec2(1.07,.94))+.31*oval(h-vec2(.8,-.72),vec2(.51,.88));
      vec2 paw=h-vec2(.418,.645+.085*step(p.x,0.));
      vec2 rear=h-vec2(1.04,-.045);
      float feet=.55*oval(paw,vec2(.226,.331))+.23*oval(paw,vec2(.385,.54))
                +.48*oval(rear,vec2(.192,.36))+.18*oval(rear,vec2(.32,.53));
      float tail=min(min(tube(p,vec2(.2,-1.95),vec2(.85,-1.98)),tube(p,vec2(.85,-1.98),vec2(1.38,-1.62))),
                     min(tube(p,vec2(1.38,-1.62),vec2(1.61,-1.1)),tube(p,vec2(1.61,-1.1),vec2(1.65,.12))));
      tail=min(tail,min(tube(p,vec2(1.65,.12),vec2(1.43,.58)),tube(p,vec2(1.43,.58),vec2(1.11,.81))));
      float lift=flick*smoothstep(-.45,.82,p.y);
      float trail=(.48-.38*lift)*exp(-tail*tail/(.042+.12*lift))+.14*exp(-tail*tail/.16);
      float a=1.-(1.-penumbra)*(1.-seat)*(1.-feet)*(1.-trail);
      vec2 edge=abs(clip.xy/clip.z);
      a*=strength*(1.-smoothstep(4.2,5.95,length(p)))*(1.-smoothstep(.80,1.,edge.x))*(1.-smoothstep(.938,1.,edge.y));
      frag=vec4(mix(vec3(.066,.052,.061),vec3(.008),light)*a,a);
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
  const solids=[...model.eyes,model.curves].map((m,i)=>({kind:m.kind,side:i?1:-1,size:m.I.length,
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
    const aim=max(face,smooth(1.05,2.1,zoom)),turn=rotation(yaw,pitch,roll),head=rotation(...look);
    // Perspective brings the tail, toes and ears nearer during an orbit.
    // Only back off when their projected bounds approach the frame.
    let halfW=1.9,halfH=2.86;
    if(face<1){
      const p=model.body.pos;
      for(let i=0;i<p.length;i+=3*67){
        const x=p[i]-.15,y=p[i+1]+1.285,z=p[i+2]+.46;
        const d=1-.072*(x*turn[2]+y*turn[5]+z*turn[8]);
        halfW=max(halfW,abs(x*turn[0]+y*turn[3]+z*turn[6])/d+.173);
        halfH=max(halfH,abs(x*turn[1]+y*turn[4]+z*turn[7])/d+.169);
      }
    }
    const full=min(w/(2*halfW),h/(2*halfH)),near=min(w/2.39,h/2.68),size=full*pow(near/full,face)*zoom;
    const use=({program,loc})=>{
      gl.useProgram(program);
      gl.uniformMatrix3fv(loc.turn,false,turn);gl.uniformMatrix3fv(loc.head,false,head);
      gl.uniform2f(loc.scale,2*size/w,2*size/h);
      gl.uniform3f(loc.centre,.15*(1-aim),mix(-1.285,.064,aim),mix(-.46,-.05,aim));
      for(const [k,v] of Object.entries({twitch,breath,flick,light,blink,pupil,fat:sqrt(1/detail),pixel:1/size}))if(loc[k])gl.uniform1f(loc[k],v);
      if(loc.gaze)gl.uniform2fv(loc.gaze,gaze);
      if(loc.mode)gl.uniform1i(loc.mode,mode);
      return loc;
    };
    const below=smooth(-.10,.10,pitch+.03);
    if(below>0){
      const loc=use(floorProgram);gl.uniform1f(loc.strength,below*(light?1.08:1));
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
      if(o.kind===4)continue;
      gl.uniform1f(loc.side,o.side);gl.uniform1i(loc.kind,o.kind);
      gl.bindVertexArray(o.vao);gl.drawElements(gl.TRIANGLES,o.size,gl.UNSIGNED_INT,0);
    }
    if(!mode){
      use(hairProgram);gl.bindVertexArray(hair);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,5,Math.floor(model.hair.count*detail));
    }
    // Filter the subpixel whiskers over the opaque coat, respecting depth.
    const whiskers=solids[2];
    loc=use(eyeProgram);gl.uniform1i(loc.kind,4);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.bindVertexArray(whiskers.vao);gl.drawElements(gl.TRIANGLES,whiskers.size,gl.UNSIGNED_INT,0);
    gl.depthMask(true);gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}
