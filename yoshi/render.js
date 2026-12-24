function renderer(canvas,parts,texture){
  let gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('Enable WebGL 2 to see Yoshi.');
  const program=gl.createProgram();
  function shader(type,src){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
  }
  shader(gl.VERTEX_SHADER,`
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 st;
    layout(location=3) in vec3 color;
    uniform vec3 angle;
    uniform vec2 scale;
    uniform float twitch;
    out vec3 N,C,P;
    out vec2 uv;
    mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
    vec3 rotate(vec3 p){
      p.xz=rot(angle.x)*p.xz;
      p.yz=rot(angle.y)*p.yz;
      p.xy=rot(angle.z)*p.xy;return p;
    }
    void main(){
      vec3 p=point;
      float ear=smoothstep(.57,1.0,p.y)*smoothstep(.42,.71,p.x);
      p.x+=ear*twitch*.11;p.y-=ear*twitch*.062;
      P=rotate(p);N=rotate(normal);C=color;uv=st;
      gl_Position=vec4((P.xy-vec2(0.,.065))*scale,-P.z*.235,1.-P.z*.092);
    }
  `);
  shader(gl.FRAGMENT_SHADER,`
    in vec3 N,C,P;
    in vec2 uv;
    uniform int kind,mode;
    uniform float blink,light,eyeSide;
    uniform vec2 gaze;
    uniform sampler2D coat;
    out vec4 frag;
    void main(){
      vec3 n=normalize(N),v=normalize(vec3(-P.xy,10.87-P.z));
      vec3 l=normalize(vec3(-.66+light*1.42,.82,.59));
      float key=dot(l,n),rim=1.-abs(dot(n,v)),shine=max(0.,dot(n,normalize(l+v)));
      vec3 c=C;
      if(kind==1||kind==5)c*=texture(coat,uv).rgb;
      if(kind==2){
        float lid=sqrt(max(0.,1.0-uv.x*uv.x))/(1.+.18*uv.x*uv.x);
        float center=-.20*blink*lid-.044*lid;
        float t=abs(uv.y-center)-lid*(.962-.934*blink);
        if(t>.032)discard;
        vec2 q=vec2(uv.x*sign(eyeSide),uv.y);
        vec2 p=q-gaze;
        float r=length(vec2(p.x,p.y*.86));
        float a=atan(p.y,p.x);
        float fleck=.043*sin(83.*a+sin(21.*r+9.*a))+.034*cos(139.*a+6.*r)+.031*sin(231.*a+15.*r);
        vec3 amber=mix(vec3(.52,.52,.29),vec3(.752,.532,.272),smoothstep(.31,.77,r));
        amber+=fleck+.045*sin(33.*r+fleck*6.);
        c=mix(vec3(.025,.038,.058),amber,smoothstep(.97,1.025,length(p/vec2(.434,.668))));
        c*=1.-.56*smoothstep(-.30,.76,uv.y+blink*.88);
        c=mix(c,vec3(.124,.057,.047),smoothstep(.77,1.,length(uv)));
        float bw=smoothstep(-.083,.0,t);
        c=mix(c,vec3(.15,.077,.075),bw);
        vec2 spec=(q-vec2(-.29+.54*light,.323))*.55+(.24*n.xy);
        float refl=1.-smoothstep(.044,.062,max(abs(spec.x),abs(spec.y)*.71));
        c+=(1.-bw)*(vec3(.61,.81,1.)*(.105*smoothstep(.08,.38,n.y)+.08*rim+.17*exp(-19.*dot(spec,spec)))+
          .88*refl*smoothstep(.004,.016,abs(spec.x+.022))+.18*pow(shine,440.));
      }
      if(mode==1)c=vec3(.82,.77,.695);
      float diffuse=.738+.254*key+.083*n.y+.126*max(0.,n.x);
      if(kind==2&&mode==0)diffuse=1.;
      if(kind==4)diffuse=.94;
      if((kind==1||kind==5)&&c.r>.59) diffuse=mix(diffuse,.943,smoothstep(.59,.84,c.r)*.72);
      vec3 col=c*diffuse;
      if(kind==1||kind==5||mode==1)col+=vec3(.96,.945,1.)*(.185*pow(rim,2.4)+.036*pow(shine,12.));
      if(kind==3)col+=.096*pow(shine,26.);
      if(mode==2)col=mix(vec3(.948,.929,.889),vec3(.178,.185,.187),light)*(.92+.085*key);
      if(mode==3)col=mix(vec3(.235,.24,.232),vec3(.933,.866,.683),light);
      frag=vec4(col,1.);
    }
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,texture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST);
  const loc={};
  for(let name of ['eyeSide','angle','scale','blink','gaze','kind','mode','light','twitch'])loc[name]=gl.getUniformLocation(program,name);
  const objects=parts.map(({V,I,lines,kind})=>{
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);
    let offset=0;
    [3,3,2,3].forEach((size,i)=>{
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset);offset+=size*4;
    });
    const wire=gl.createBuffer(),solid=gl.createBuffer();
    if(I){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(lines),gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,solid);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
    }
    return {vao,wire,solid,lineCount:lines.length,kind,side:Math.sign(V[0]),size:I?I.length:V.length/stride,indexed:!!I};
  });
  return ({yaw=0,pitch=0,roll=0,zoom=1,blink=0,mode=0,light=0,gaze=[0,0],twitch=0}={})=>{
    const {width:w,height:h}=canvas;
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const size=min(w*.751,h*.766)*zoom;
    gl.uniform2f(loc.scale,size/w,size/h);
    gl.uniform3f(loc.angle,yaw,pitch,roll);
    gl.uniform2fv(loc.gaze,gaze);gl.uniform1f(loc.blink,blink);
    gl.uniform1i(loc.mode,mode);gl.uniform1f(loc.light,light);gl.uniform1f(loc.twitch,twitch);
    if(mode===2){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)}
    for(let o of objects){
      if(o.kind===5&&mode)continue;
      gl.uniform1f(loc.eyeSide,o.side);gl.bindVertexArray(o.vao);gl.uniform1i(loc.kind,o.kind);
      if(o.indexed){
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.solid);
        gl.drawElements(gl.TRIANGLES,o.size,gl.UNSIGNED_INT,0);
      }
      else gl.drawArrays(gl.TRIANGLES,0,o.size);
    }
    if(mode===2){
      gl.disable(gl.POLYGON_OFFSET_FILL);gl.uniform1i(loc.mode,3);
      for(let o of objects){
        if(!o.indexed)continue;
        gl.bindVertexArray(o.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.wire);
        gl.uniform1i(loc.kind,o.kind);gl.uniform1f(loc.eyeSide,o.side);
        gl.drawElements(gl.LINES,o.lineCount,gl.UNSIGNED_INT,0);
      }
    }
  };
}
