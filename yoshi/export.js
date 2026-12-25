// Package the neutral sculpture locally: skin, eyes, whiskers and a lighter coat of real hairs.
// glTF expects linear vertex colours and metre coordinates.
function exportPortrait(model){
  const doc={asset:{version:'2.0',generator:'Face / Yoshi'},scene:0,scenes:[{name:'Yoshi Babaganoush',nodes:[]}],
    nodes:[],meshes:[],materials:[],bufferViews:[],accessors:[]};
  const chunks=[],scale=.076;
  let length=0;
  function view(bytes,target){
    const idx=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.byteLength,target})-1;
    const padding=(-bytes.byteLength)&3;
    chunks.push(bytes,new Uint8Array(padding));length+=bytes.byteLength+padding;
    return idx;
  }
  function field(arr,n,extra={}){
    const type=arr instanceof Uint32Array?5125:arr instanceof Uint8Array?5121:5126;
    return doc.accessors.push({bufferView:view(arr,n===1?34963:34962),componentType:type,
      count:arr.length/n,type:['','SCALAR','VEC2','VEC3','VEC4'][n],...extra})-1;
  }
  const byte=v=>Math.round(255*pow(clamp(v),2.2));
  function add(name,pos,norm,col,index,roughness){
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
    for(let i=0;i<pos.length;i++){pos[i]*=scale;const v=pos[i],k=i%3;if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v}
    const attributes={POSITION:field(pos,3,{min:lo.map(Math.fround),max:hi.map(Math.fround)}),NORMAL:field(norm,3),COLOR_0:field(col,4,{normalized:true})};
    const material=doc.materials.push({name,doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:roughness}})-1;
    const mesh=doc.meshes.push({name,primitives:[{attributes,material,indices:index?field(index,1):undefined}]})-1;
    doc.scenes[0].nodes.push(doc.nodes.push({name,mesh})-1);
  }
  function put(norm,i,x,y,z){const l=hypot(x,y,z);if(l){norm[i]=x/l;norm[i+1]=y/l;norm[i+2]=z/l}else norm[i+2]=1}
  {
    const {data,pos,I,count}=model.body,s=new Int8Array(data.buffer,data.byteOffset,data.length);
    const norm=new Float32Array(3*count),col=new Uint8Array(4*count);
    for(let i=0;i<count;i++){
      const o=i*STRIDE,region=data[o+18]/50|0,pale=region>0&&region<4?0:smooth(.45,.55,data[o+15]/255);
      put(norm,3*i,s[o+6],s[o+7],s[o+8]);
      for(let k=0;k<3;k++)col[4*i+k]=byte(mix(data[o+12+k]/255,WHITE[k],pale)*(region?1:.86));
      col[4*i+3]=255;
    }
    add('Yoshi',pos.slice(),norm,col,I.slice(),.9);
  }
  for(const m of [...model.eyes,model.whiskers]){
    const n=m.V.length/9,pos=new Float32Array(3*n),norm=new Float32Array(3*n),col=new Uint8Array(4*n);
    for(let i=0;i<n;i++){
      for(let k=0;k<3;k++){pos[3*i+k]=m.V[9*i+k];col[4*i+k]=byte(m.V[9*i+6+k])}
      put(norm,3*i,m.V[9*i+3],m.V[9*i+4],m.V[9*i+5]);col[4*i+3]=255;
    }
    add(m.name,pos,norm,col,m.I,m.kind===2?.08:.6);
  }
  {
    // One triangle per hair, thickened to cover for the hairs left out.
    const {data,count}=model.hair,n=min(count,230000),H=new DataView(data.buffer,data.byteOffset,data.length);
    const pos=new Float32Array(9*n),norm=new Float32Array(9*n),col=new Uint8Array(12*n),fat=sqrt(count/n)*1.15;
    for(let i=0;i<n;i++){
      const o=i*HAIR,s=k=>H.getInt8(o+k)/127,p=[0,1,2].map(k=>H.getInt16(o+2*k,true)/32767*RANGE);
      const N=[s(8),s(9),s(10)],D=[s(12),s(13),s(14)],len=s(11)*.4,w=H.getInt16(o+6,true)/32767*.02*fat;
      const a=unit(cross(N,D)),q=i*9;
      for(let v=0;v<3;v++){
        const side=v===2?0:v*2-1;
        for(let k=0;k<3;k++){
          pos[q+3*v+k]=p[k]+a[k]*side*w+(v===2?D[k]*len:0);
          col[12*i+4*v+k]=byte(data[o+16+k]/255*(v===2?1.06:.84));
        }
        put(norm,q+3*v,N[0]+D[0]*.3,N[1]+D[1]*.3,N[2]+D[2]*.3);col[12*i+4*v+3]=255;
      }
    }
    add('Coat',pos,norm,col,null,.95);
  }
  doc.buffers=[{byteLength:length}];
  const json=new TextEncoder().encode(JSON.stringify(doc)),padding=(-json.length)&3;
  const header=new Uint32Array([0x46546c67,2,28+json.length+padding+length,json.length+padding,0x4e4f534a]);
  return new Blob([header,json,new Uint8Array(padding).fill(32),new Uint32Array([length,0x004e4942]),...chunks],
    {type:'model/gltf-binary'});
}
