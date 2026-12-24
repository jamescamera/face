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
      gl_Position=vec4((P.xy-vec2(0.,.11))*scale,-P.z*.235,1.-P.z*.092);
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
        // Tear duct, amber iris with a pale collar and a rounded vertical pupil.
        float lid=sqrt(max(0.,1.0-uv.x*uv.x))/(1.+.19*uv.x*uv.x);
        float center=-.20*blink*lid-.055*lid;
        float t=abs(uv.y-center)-lid*(.93-.907*blink);
        if(t>.032)discard;
        vec2 q=vec2(uv.x*eyeSide,uv.y);
        vec2 p=q-gaze-vec2(.064*eyeSide,.031);
        float r=length(vec2(p.x,p.y*.865));
        float a=atan(p.y,p.x);
        float fibers=.042*sin(83.*a+sin(21.*r+9.*a))+.036*cos(139.*a+6.*r)+.021*sin(231.*a+15.*r);
        vec3 amber=mix(vec3(.501,.515,.295),vec3(.713,.53,.307),smoothstep(.386,.827,r));
        amber+=fibers*(.64+.24*cos(a*11.))+.024*sin(33.*r+fibers*6.);
        float pupil=length(vec2(p.x*(1.+p.y*p.y*.65)/mix(.374,.519,light),p.y/.631));
        c=mix(vec3(.039,.052,.059),amber,smoothstep(.954,1.04,pupil));
        c=mix(c,vec3(.179,.094,.084),smoothstep(.718,.941,r));
        c=mix(c,vec3(.528,.435,.409),smoothstep(.841,1.051,r)*smoothstep(.35,.91,-uv.x));
        c*=1.-.661*smoothstep(-.268,.816,uv.y+blink*.88);
        float bw=smoothstep(-.092,.0,t);
        c=mix(c,vec3(.154,.102,.099),bw);
        // Wide upper window reflection with a soft blue roll-off.
        vec2 spec=(q-vec2(-.183+.389*light,.396))*.572+.19*n.xy;
        spec.y+=spec.x*spec.x*.91;
        float window=1.-smoothstep(.075,.134,max(abs(spec.x)*.758,abs(spec.y)*1.59));
        vec3 sky=vec3(.68,.846,1.)*(.113*smoothstep(-.22,.65,uv.y)+.11*rim+.118*exp(-16.*dot(spec,spec)));
        c+=(1.-bw)*(sky+vec3(.77,.902,1.)*.565*window*(.97+.1*sin(120.*spec.x))+.175*pow(shine,320.));
      }
      if(mode==1)c=vec3(.82,.77,.695);
      float diffuse=.754+.302*key+.09*n.y+.067*max(0.,n.x);
      if(kind==2&&mode==0)diffuse=1.;
      if(kind==4)diffuse=.94;
      if((kind==1||kind==5)&&c.r>.59) diffuse=mix(diffuse,.926,smoothstep(.59,.84,c.r)*.53);
      vec3 col=c*diffuse;
      if(kind==1||kind==5||mode==1)col+=vec3(.96,.945,1.)*(.263*pow(rim,3.5)+.058*pow(shine,11.));
      if(kind==3)col+=.064*pow(shine,31.);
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
    const size=min(w*.716,h*.747)*zoom;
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
