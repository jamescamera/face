// Package the neutral sculpture locally, retaining the coat and separate eyes.
// glTF expects linear vertex colours, sRGB textures and metre coordinates.
function exportPortrait(parts,coat){
  const doc={
    asset:{version:'2.0',generator:'Face / Yoshi'},scene:0,scenes:[{name:'Yoshi Babaganoush',nodes:[]}],
    nodes:[],meshes:[],materials:[],bufferViews:[],accessors:[],textures:[{source:0}]
  };
  const chunks=[];
  let length=0;
  function view(bytes,target){
    let idx=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.byteLength,target})-1;
    let padding=(-bytes.byteLength)&3;
    chunks.push(bytes,new Uint8Array(padding));length+=bytes.byteLength+padding;
    return idx;
  }
  doc.images=[{bufferView:view(coat),mimeType:'image/jpeg'}];
  function field(arr,n,extra={}){
    const type=arr instanceof Uint32Array?5125:arr instanceof Uint8Array?5121:5126;
    return doc.accessors.push({bufferView:view(arr,n===1?34963:34962),componentType:type,
      count:arr.length/n,type:['','SCALAR','VEC2','VEC3','VEC4'][n],...extra})-1;
  }
  for(let {V,I,kind,name} of parts){
    const textured=kind===1||kind===5;
    const N=V.length/stride,pos=new Float32Array(3*N),norm=new Float32Array(3*N);
    const uv=textured?new Float32Array(2*N):null,col=new Uint8Array(4*N);
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
    for(let i=0;i<N;i++){
      let o=i*stride;
      if(uv){uv[2*i]=V[o+6];uv[2*i+1]=V[o+7]}
      for(let j=0;j<3;j++){
        const k=i*3+j;
        pos[k]=V[o+j]*.076;
        lo[j]=min(lo[j],pos[k]);hi[j]=max(hi[j],pos[k]);
        norm[k]=V[o+3+j];
        let value=V[o+8+j];
        col[i*4+j]=Math.round(255*pow(clamp(value),2.2));
      }
      if(!hypot(norm[i*3],norm[i*3+1],norm[i*3+2]))norm[i*3+2]=1;
      col[i*4+3]=255;
    }
    const attributes={POSITION:field(pos,3,{min:lo,max:hi}),NORMAL:field(norm,3),COLOR_0:field(col,4,{normalized:true})};
    if(uv)attributes.TEXCOORD_0=field(uv,2);
    const material=doc.materials.push({name,doubleSided:true,pbrMetallicRoughness:{
      metallicFactor:0,roughnessFactor:kind===2?.18:kind===3?.52:.94,
      baseColorTexture:textured?{index:0}:undefined
    }})-1;
    const mesh=doc.meshes.push({name,primitives:[{attributes,material,indices:I?field(I,1):undefined}]})-1;
    doc.scenes[0].nodes.push(doc.nodes.push({name,mesh})-1);
  }
  doc.buffers=[{byteLength:length}];
  let json=new TextEncoder().encode(JSON.stringify(doc)),padding=(-json.length)&3;
  const header=new Uint32Array([0x46546c67,2,28+json.length+padding+length,json.length+padding,0x4e4f534a]);
  return new Blob([header,json,new Uint8Array(padding).fill(32),new Uint32Array([length,0x004e4942]),...chunks],
    {type:'model/gltf-binary'});
}
