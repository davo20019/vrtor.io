import { Color3, MaterialPluginBase, Mesh, PBRMaterial, Texture, VertexData } from '@babylonjs/core';
const BASE=import.meta.env.BASE_URL;
async function load(path,kind){
  const r=await fetch(`${BASE}models/${path}`);
  if(!r.ok)throw new Error('The elevation data could not load.');
  return kind==='json'?r.json():r.arrayBuffer();
}
// The real ground round the citadel (assets-src/machu/site_terrain.py): Copernicus DEM inside 10 km, the Mapzen
// ranges beyond, the model set where it stands and the summits radar misses restored to their surveyed heights.
// Grids are in the map's east-north frame; each vertex is turned onto the model with the landmark fit.
export async function buildTerrain(scene,grain){
  const [site,land]=await Promise.all([load('site-terrain.json','json'),load('andes-landscape.json','json')]);
  const g=site.grids,[near,mid,far]=await Promise.all([g.near,g.mid,g.far].map(x=>load(x.file)));
  const {scale:s,rotation:[[r00,r01],[r10,r11]],offset:[t0,t1]}=site.toMap;
  // Scene (x, z) -> map (east, north): p = s R (-x, -z) + t; and back.
  const toMap=[-s*r00,-s*r01,-s*r10,-s*r11,t0,t1];
  const toScene=(e,n)=>{const a=e-t0,b=n-t1;return [-(r00*a+r10*b)/s,-(r01*a+r11*b)/s];};
  function build(name,grid,buffer,hole){
    const n=grid.resolution,size=grid.extent;
    if(buffer.byteLength!==n*n*4)throw new Error('The elevation data is incomplete.');
    const h=new Float32Array(buffer),positions=new Float32Array(n*n*3),indices=[];
    for(let r=0;r<n;r++)for(let c=0;c<n;c++){
      const e=(c/(n-1)-.5)*size,nn=(r/(n-1)-.5)*size,[x,z]=toScene(e,nn),i=(r*n+c)*3;
      positions[i]=x;positions[i+1]=h[r*n+c];positions[i+2]=z;
    }
    // The inner grid's square is cut out along shared grid lines; the inner grid's outer cell meets these heights.
    const half=hole/2+1e-3;
    for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){
      const e=((c+.5)/(n-1)-.5)*size,nn=((r+.5)/(n-1)-.5)*size;
      if(hole&&Math.abs(e)<half&&Math.abs(nn)<half)continue;
      const a=r*n+c,b=a+1,d=a+n,f=d+1;
      // Counter-clockwise from above in the map frame faces up once turned into the scene.
      indices.push(a,b,f,a,f,d);
    }
    const normals=new Float32Array(positions.length);VertexData.ComputeNormals(positions,indices,normals);
    const data=new VertexData();data.positions=positions;data.indices=indices;data.normals=normals;
    const mesh=new Mesh(name,scene);data.applyToMesh(mesh);
    mesh.isPickable=false;mesh.freezeWorldMatrix();
    return mesh;
  }
  const imagery=name=>{
    const t=new Texture(`${BASE}models/${(name==='site'?site.imagery:land.imagery[name]).texture}`,scene,false,true,Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE;return t;
  };
  const material=(name,image,extent)=>{
    const m=new PBRMaterial(name,scene);m.albedoColor=Color3.White();m.metallic=0;m.roughness=1;
    // The sky probe sees only blue sky; forest in shade also gets green light back from the slopes round it.
    m.environmentIntensity=.55;
    new TerrainCover(m,grain,image,extent,toMap);return m;
  };
  // Close by, the site's own uncompressed image (block compression shows as scales at 5 m a pixel).
  const siteMat=material('site-cover',imagery('site'),site.imagery.extent);
  const nearMat=material('mountain-cover',imagery('near'),land.imagery.near.extent);
  const meshes=[
    build('Andean-terrain',g.near,near,0),
    build('Andean-slopes',g.mid,mid,g.near.extent),
    build('Andean-ranges',g.far,far,g.mid.extent),
  ];
  meshes[0].material=siteMat;meshes[1].material=nearMat;
  meshes[2].material=material('distant-range-cover',imagery('far'),land.imagery.far.extent);
  return meshes;
}

// Satellite colour (Sentinel-2 cloudless) on the real relief, now registered: the imagery is read at the map
// position of every pixel. Close by, where its 5 m pixels would read as paint, the forest gets crowns that the
// sun lights.
class TerrainCover extends MaterialPluginBase {
  constructor(material,texture,imagery,extent,toMap){
    super(material,'TerrainCover',200,{},true,true);
    this.texture=texture;this.imagery=imagery;this.extent=extent;this.toMap=toMap;
  }
  getClassName(){return 'TerrainCover';}
  getUniforms(){return {ubo:[{name:'terrainExtent',size:1,type:'float'},{name:'terrainMapA',size:4,type:'vec4'},{name:'terrainMapB',size:2,type:'vec2'}],
    fragment:'uniform float terrainExtent;uniform vec4 terrainMapA;uniform vec2 terrainMapB;'};}
  isReadyForSubMesh(){return this.texture.isReady()&&this.imagery.isReady();}
  getSamplers(samplers){samplers.push('terrainCoverSampler','terrainImagerySampler');}
  getActiveTextures(textures){textures.push(this.texture,this.imagery);}
  hasTexture(texture){return texture===this.texture||texture===this.imagery;}
  bindForSubMesh(buffer){
    const m=this.toMap;
    buffer.updateFloat('terrainExtent',this.extent);buffer.updateFloat4('terrainMapA',m[0],m[1],m[2],m[3]);buffer.updateFloat2('terrainMapB',m[4],m[5]);
    buffer.setTexture('terrainCoverSampler',this.texture);buffer.setTexture('terrainImagerySampler',this.imagery);
  }
  getCustomCode(type){return type==='fragment'?{
    CUSTOM_FRAGMENT_DEFINITIONS:`uniform sampler2D terrainCoverSampler;uniform sampler2D terrainImagerySampler;
      vec2 terrainHash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
      // Tree crowns on a jittered grid: distance to the nearest crown's centre, its radius and the offset to it.
      vec4 terrainCrown(vec2 x){
        vec2 cell=floor(x),best=vec2(0.);float d=9.,r=1.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 c=cell+vec2(float(i),float(j)),h=terrainHash(c),o=c+.05+h*.9-x;
          // Crowns of all sizes, a few emergent trees standing over the rest.
          float rr=.38+.5*pow(fract(h.x*7.13+h.y*3.7),1.6),dd=length(o)/rr-rr*.25;
          if(dd<d){d=dd;r=rr;best=o;}
        }
        return vec4(d,r,best);
      }`,
    CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
      vec2 mapAt=vec2(dot(terrainMapA.xy,vPositionW.xz),dot(terrainMapA.zw,vPositionW.xz))+terrainMapB;
      float cover=texture2D(terrainCoverSampler,mapAt*.0007).r;
      // The cloudless mosaic is tone-compressed; restore canopy-like albedo.
      vec3 photo=min(pow(texture2D(terrainImagerySampler,mapAt/terrainExtent+.5).rgb,vec3(2.2))*4.,vec3(.85));
      photo*=mix(.9,1.06,cover);
      // Shade the satellite saw (steep faces turned from the morning sun) is lit again here: even it out, keeping hue.
      float seen=dot(photo,vec3(.2126,.7152,.0722));
      photo*=clamp(pow(.085/max(seen,.004),.55),.8,2.2);
      // Forest shows dark in the imagery; grassland, scrub and crops lighter: only forest gets crowns.
      float forest=1.-smoothstep(.09,.17,seen);
      // In the satellite's shadows the air's blue haze outweighs the leaves: give vegetation back its green.
      float leafy=smoothstep(-.03,.02,photo.g-photo.r);
      photo.b=mix(photo.b,min(photo.b,photo.g*.62),leafy);photo.r=mix(photo.r,min(photo.r,photo.g*.92),leafy*.6);
      // Cliffs keep the imagery's own grey: overhead, every exposed slab shows. Trees thin out past 60 degrees.
      float slope=1.-abs(normalW.y),rock=smoothstep(.45,.7,slope)*(1.-smoothstep(.0,.06,photo.g-photo.r));
      // The forest's crowns, 6.5 m apart, lit by the sun as rounded tops; gone before they shrink to a pixel, and
      // on slopes too steep for a view from above to lay them out.
      float pixel=length(fwidth(mapAt))/6.5,keep=(1.-smoothstep(.12,.35,pixel))*(1.-rock)*forest*leafy*(1.-smoothstep(.22,.42,slope))
        // Seen edge on, crowns laid out from above would stack like tiles: only where the slope faces you.
        *smoothstep(.3,.55,abs(dot(normalW,viewDirectionW)));
      if(keep>0.){
        vec4 crown=terrainCrown(mapAt/6.5);
        vec2 tone=terrainHash(floor(mapAt/6.5)+floor(crown.zw*4.));
        // Ragged outlines: branches reach out and leave gaps round every crown.
        float lobes=sin(atan(crown.w,crown.z)*5.+tone.x*6.3)*.1+(texture2D(terrainCoverSampler,mapAt*.045).r-.5)*.5;
        float reach=crown.x*(1.+lobes);
        float inside=1.-smoothstep(.55,1.05,reach),top=sqrt(max(0.,1.-min(reach*reach,1.)));
        // Clumps of leaves a few tens of centimetres across, in and out of their own shade.
        float leaves=texture2D(terrainCoverSampler,mapAt*.012+tone).r;
        vec2 tilt=-crown.zw/crown.y*inside;
        vec3 tiltW=vec3(terrainMapA.x*tilt.x+terrainMapA.z*tilt.y,0.,terrainMapA.y*tilt.x+terrainMapA.w*tilt.y);
        normalW=normalize(mix(normalW,normalize(normalW*max(top,.35)+normalize(tiltW+1e-5)*length(tilt)*.55),keep));
        // Each crown its own green: some yellower, some bluer, lighter and darker; the gaps between in shade.
        vec3 own=mix(vec3(1.12,1.04,.82),vec3(.9,1.,1.1),tone.y)*mix(.78,1.2,tone.x);
        photo*=mix(vec3(1.),mix(vec3(.5),own*(.8+.25*top)*mix(.8,1.15,leaves),inside),keep);
      }
      // Steep faces stretch the imagery's pixels down the slope: break them with clumps of scrub 2 and 6 m across,
      // projected from the side (one noise texel each, read smoothly).
      vec3 sideW=pow(abs(normalW),vec3(4.));sideW/=dot(sideW,vec3(1.));
      float scrub=texture2D(terrainCoverSampler,vPositionW.zy*.0025).r*sideW.x+texture2D(terrainCoverSampler,vPositionW.xy*.0025).r*sideW.z+texture2D(terrainCoverSampler,mapAt*.0025).r*sideW.y;
      float clumps=texture2D(terrainCoverSampler,vPositionW.zy*.0006+.3).r*sideW.x+texture2D(terrainCoverSampler,vPositionW.xy*.0006+.3).r*sideW.z+texture2D(terrainCoverSampler,mapAt*.0006+.3).r*sideW.y;
      float onSteep=smoothstep(.2,.45,slope);
      // (The grain texture's values sit mostly between .75 and .9, a seventh near .55 and a seventh near 1.)
      photo*=mix(1.,mix(.55,1.3,clamp(((scrub*.4+clumps*.6)-.62)/.32,0.,1.)),onSteep);
      // Granite slabs between the scrub, streaked down the fall line as on Huayna Picchu's faces.
      // Projected from the side only (a projection that follows the surface swirls on a cone), stretched down the
      // fall line: one texel 25 m across and 80 m down.
      float streaks=texture2D(terrainCoverSampler,vec2(vPositionW.z*.00016,vPositionW.y*.00005)+.13).r*(sideW.x+sideW.y*.5)+texture2D(terrainCoverSampler,vec2(vPositionW.x*.00016,vPositionW.y*.00005)+.57).r*(sideW.z+sideW.y*.5);
      float slab=smoothstep(.3,.5,slope)*smoothstep(.8,.9,streaks*.75+clumps*.25);
      photo=mix(photo,vec3(.13,.125,.115)*mix(.8,1.15,scrub),slab*.6);
      surfaceAlbedo=photo;
    `,
  }:null;}
}
