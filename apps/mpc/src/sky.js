import { Color3, Color4, DynamicTexture, ImageProcessingConfiguration, MaterialPluginBase, Mesh, MeshBuilder, StandardMaterial, Texture, Vector3, VertexBuffer } from '@babylonjs/core';

// Sky colour follows the sun: a clearer zenith, haze at the horizon matching the fog,
// and forward-scattered glow around the sun. Vertex colours avoid any UV or seam issues.
const PRESETS = [
  {zenith:'#2a6aae',horizon:'#bdd3de',glow:'#fff4dc'},
  {zenith:'#35679f',horizon:'#d8d3c6',glow:'#ffd9a0'},
];
export function createSky(scene){
  const mesh=MeshBuilder.CreateSphere('sky',{diameter:60000,segments:48,sideOrientation:Mesh.BACKSIDE},scene);
  const mat=new StandardMaterial('sky',scene);
  mat.disableLighting=true;mat.diffuseColor=Color3.Black();mat.emissiveColor=Color3.White();mat.backFaceCulling=false;
  const processing=new ImageProcessingConfiguration();processing.toneMappingEnabled=false;
  mat.imageProcessingConfiguration=processing;
  const clouds=new Clouds(mat,cloudTexture(scene));
  mesh.material=mat;mesh.isPickable=false;mesh.infiniteDistance=true;mesh.applyFog=false;
  const positions=mesh.getVerticesData(VertexBuffer.PositionKind),colors=new Float32Array(positions.length/3*4);
  function update(sunDirection,preset){
    const p=PRESETS[preset],zenith=Color3.FromHexString(p.zenith),horizon=Color3.FromHexString(p.horizon),glow=Color3.FromHexString(p.glow);
    const s=sunDirection.scale(-1).normalize();
    for(let i=0,j=0;i<positions.length;i+=3,j+=4){
      const len=Math.hypot(positions[i],positions[i+1],positions[i+2]),x=positions[i]/len,y=positions[i+1]/len,z=positions[i+2]/len;
      const e=Math.max(0,y),haze=Math.pow(1-e,4),below=Math.min(0,y);
      const g=Math.max(0,x*s.x+y*s.y+z*s.z),scatter=.16*Math.pow(g,6)+.32*Math.pow(g,48);
      for(let k=0;k<3;k++){
        const key=['r','g','b'][k];
        const base=(zenith[key]+(horizon[key]-zenith[key])*haze)*(1+below*.35);
        colors[j+k]=Math.min(1,base+glow[key]*scatter);
      }
      colors[j+3]=1;
    }
    mesh.setVerticesData(VertexBuffer.ColorKind,colors,true);
    clouds.sun.copyFrom(s);clouds.horizon.copyFrom(horizon);clouds.warm=preset;
    scene.fogColor=horizon;scene.clearColor=new Color4(horizon.r,horizon.g,horizon.b,1);
  }
  return {mesh,update};
}

// Tileable cloud density: value noise summed over six octaves, made once on the CPU (no per-pixel noise in the
// headset). Red is the density, green the same field a little toward the sun, for the clouds' lit edges.
function cloudTexture(scene){
  const N=512,t=new DynamicTexture('cloud-field',{width:N,height:N},scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  let seed=20261213;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const field=new Float32Array(N*N);
  for(let o=0,cells=4,amp=.5;o<6;o++,cells*=2,amp*=.5){
    const lattice=new Float32Array(cells*cells).map(random),k=cells/N;
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const u=x*k,v=y*k,i=Math.floor(u),j=Math.floor(v),fu=u-i,fv=v-j,su=fu*fu*(3-2*fu),sv=fv*fv*(3-2*fv);
      const a=lattice[j%cells*cells+i%cells],b=lattice[j%cells*cells+(i+1)%cells],c=lattice[(j+1)%cells*cells+i%cells],d=lattice[(j+1)%cells*cells+(i+1)%cells];
      field[y*N+x]+=amp*((a*(1-su)+b*su)*(1-sv)+(c*(1-su)+d*su)*sv);
    }
  }
  const ctx=t.getContext(),img=ctx.createImageData(N,N);
  for(let i=0;i<N*N;i++){const v=Math.max(0,Math.min(255,(field[i]-.18)*1.6*255));img.data[i*4]=img.data[i*4+1]=v;img.data[i*4+2]=0;img.data[i*4+3]=255;}
  ctx.putImageData(img,0,0);t.update(false);t.wrapU=t.wrapV=Texture.WRAP_ADDRESSMODE;t.gammaSpace=false;
  return t;
}

// Clouds on a layer about 1.5 km above the citadel: broken cumulus, grey underneath, bright where the sun
// catches their edges, thinning into the haze toward the horizon and drifting slowly.
class Clouds extends MaterialPluginBase{
  constructor(material,texture){
    super(material,'Clouds',210,{},true,true);
    this.texture=texture;this.sun=new Vector3(0,1,0);this.horizon=new Color3(.74,.83,.87);this.warm=0;this.start=performance.now();
  }
  getClassName(){return 'Clouds';}
  getUniforms(){return {ubo:[{name:'cloudSun',size:3,type:'vec3'},{name:'cloudHorizon',size:3,type:'vec3'},{name:'cloudTime',size:2,type:'vec2'}],
    fragment:'uniform vec3 cloudSun;uniform vec3 cloudHorizon;uniform vec2 cloudTime;'};}
  isReadyForSubMesh(){return this.texture.isReady();}
  getSamplers(samplers){samplers.push('cloudSampler');}
  getActiveTextures(textures){textures.push(this.texture);}
  hasTexture(texture){return texture===this.texture;}
  bindForSubMesh(buffer){
    buffer.updateVector3('cloudSun',this.sun);buffer.updateColor3('cloudHorizon',this.horizon);
    buffer.updateFloat2('cloudTime',(performance.now()-this.start)/1000,this.warm);buffer.setTexture('cloudSampler',this.texture);
  }
  getCustomCode(type){return type==='fragment'?{
    CUSTOM_FRAGMENT_DEFINITIONS:'uniform sampler2D cloudSampler;',
    CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR:`
      vec3 skyDir=-viewDirectionW;
      if(skyDir.y>0.){
        vec2 drift=vec2(.0021,.0009)*cloudTime.x;
        vec2 at=skyDir.xz/(skyDir.y+.06)*.11+drift;
        vec2 toSun=normalize(cloudSun.xz+1e-4)*.012;
        float dense=texture2D(cloudSampler,at).r,dense2=texture2D(cloudSampler,at*2.3+.37).r;
        float d=dense*.8+dense2*.2,cover=smoothstep(.37,.68,d);
        float ahead=texture2D(cloudSampler,at+toSun).r*.8+dense2*.2;
        float lit=clamp(.62+(d-ahead)*5.,0.,1.);
        float glow=pow(max(0.,dot(skyDir,cloudSun)),8.);
        vec3 warm=cloudTime.y>.5?vec3(1.,.9,.76):vec3(1.,.98,.95);
        vec3 cloud=mix(vec3(.55,.58,.63),warm,lit)*(1.+glow*.35)*mix(.82,1.,smoothstep(.55,.9,d));
        // Toward the horizon the layer is seen edge on, through the haze.
        float far=smoothstep(.02,.28,skyDir.y);
        cloud=mix(cloudHorizon,cloud,far*.85+.15);
        color.rgb=mix(color.rgb,cloud,cover*mix(.35,.95,far));
      }
    `,
  }:null;}
}
