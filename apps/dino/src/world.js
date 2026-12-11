// What both worlds share: a sky, a ground lit by a baked picture of its light, plants in their hundreds, a person for size.
import { Color3, Constants, DirectionalLight, HemisphericLight, MaterialPluginBase, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, Scene, ShaderMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { BASE, model, tex } from './assets.js';
import { covered, Soft } from './plugins.js';

/** A dome with a picture of the top half of the sky, its sun turned to stand where `sun` points. */
export function createSky(scene, file, sun, below) {
  const dome = MeshBuilder.CreateSphere('sky', { diameter: 2, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const m = new ShaderMaterial('sky', scene, {
    vertexSource: 'precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 d; void main() { d = position; vec4 p = worldViewProjection * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }',
    fragmentSource: `precision highp float; varying vec3 d; uniform sampler2D map; uniform float turn; uniform vec3 below;
      void main() {
        vec3 n = normalize(d);
        float u = atan(n.x, n.z) / 6.2831853 + 0.5 + turn;
        float v = acos(clamp(n.y, -1.0, 1.0)) / 1.5707963;
        vec2 s = vec2(fract(u), min(v, 0.996));
        vec3 c = textureLod(map, s, 0.0).rgb;
        gl_FragColor = vec4(mix(c, below, smoothstep(0.985, 1.02, v)), 1.0);
      }`,
  }, { attributes: ['position'], uniforms: ['worldViewProjection', 'turn', 'below'], samplers: ['map'] });
  const t = tex(scene, file, { aniso: 1 });
  t.wrapV = Texture.CLAMP_ADDRESSMODE;
  m.setTexture('map', t);
  m.setFloat('turn', -Math.atan2(sun.x, sun.z) / (2 * Math.PI));
  m.setColor3('below', below);
  m.disableDepthWrite = true;
  m.backFaceCulling = false;
  dome.material = m;
  dome.infiniteDistance = true;
  dome.scaling.setAll(50);
  dome.isPickable = false;
  dome.alwaysSelectAsActiveMesh = true;
  dome.renderingGroupId = 0;
  dome.alphaIndex = -1;
  return dome;
}

const spread = (t, uv) => `textureGrad(${t}, ${uv}, dFdx(${uv}) * ${TEXTURE_SPREAD.toFixed(3)}, dFdy(${uv}) * ${TEXTURE_SPREAD.toFixed(3)})`;

/** Ground: two pictures mixed by a third rule, the baked light over it, the animal's own shadow moving with it. */
export class Ground extends MaterialPluginBase {
  constructor(m, o) {
    super(m, 'Ground', 180, { GROUNDMIX: false }, false);
    this.o = o;
    this.shadow = { z: 0, skin: 0, walk: 0 };
    this._pluginManager._addPlugin(this);    // only now: it asks for the code at once
    this._enable(true);
  }
  getClassName() { return 'Ground'; }
  prepareDefines(d) { d.GROUNDMIX = true; }
  getSamplers(s) { s.push('gA', 'gB', 'gLight', 'gShade'); }
  getUniforms() { return { ubo: [{ name: 'gPut', size: 4, type: 'vec4' }, { name: 'gWalk', size: 1, type: 'float' }], fragment: 'uniform vec4 gPut; uniform float gWalk;' }; }
  isReadyForSubMesh() { return [this.o.a, this.o.b, this.o.light, this.o.shade].every((t) => t.isReady()); }
  bindForSubMesh(ubo) {
    ubo.updateFloat4('gPut', this.shadow.z, this.shadow.skin, 1 / this.o.reach, 1 / this.o.shadeReach);
    ubo.updateFloat('gWalk', this.shadow.walk);
    ubo.setTexture('gA', this.o.a);
    ubo.setTexture('gB', this.o.b);
    ubo.setTexture('gLight', this.o.light);
    ubo.setTexture('gShade', this.o.shade);
  }
  getCustomCode(type) {
    if (type === 'vertex') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D gA; uniform sampler2D gB; uniform sampler2D gLight; uniform sampler2D gShade;
        float gRough(vec2 p) { return 0.5 + 0.25 * sin(p.x * 0.9 + 1.7 * sin(p.y * 0.53)) + 0.25 * sin(p.y * 1.13 + 1.3 * sin(p.x * 0.71 + 2.0)); }
        vec3 gBaked;`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        { vec2 w = vec2(-vPositionW.x, vPositionW.z);
          vec2 ua = w / ${this.o.sizeA.toFixed(2)}, ub = w.yx / ${this.o.sizeB.toFixed(2)}, uc = w.yx / ${(this.o.sizeA * 3.7).toFixed(2)};
          vec3 ca = ${spread('gA', 'ua')}.rgb, cb = ${spread('gB', 'ub')}.rgb, cc = ${spread('gA', 'uc')}.rgb;
          ca = ca * (0.55 + 0.9 * cc) ; ca *= ca; cb *= cb;
          { ${this.o.mix} }
          vec2 l = w * gPut.z * 0.5 + 0.5;
          float edge = smoothstep(0.5, 0.40, max(abs(l.x - 0.5), abs(l.y - 0.5)));
          gBaked = mix(vec3(1.0), texture2D(gLight, vec2(l.x, 1.0 - l.y)).rgb * 1.5, edge);
          vec2 k = vec2(w.x, w.y - gPut.x) * gPut.w * 0.5 + 0.5;
          if (k.x > 0.0 && k.x < 1.0 && k.y > 0.0 && k.y < 1.0) { vec3 sh = texture2D(gShade, vec2(k.x, 1.0 - k.y)).rgb; gBaked *= mix(sh.r, mix(sh.g, sh.b, gWalk), gPut.y); }
        }`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: 'finalDiffuse *= gBaked; finalSpecularScaled *= gBaked.r;',
    };
  }
}

export function plantMaterial(scene, name, file, sway, reach) {
  const m = new PBRMaterial(name, scene);
  m.albedoTexture = tex(scene, file, { aniso: 4 });
  m.albedoTexture.hasAlpha = true;
  m.useAlphaFromAlbedoTexture = true;
  m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  m.alphaCutOff = 0.08;
  m.metallic = 0;
  m.roughness = 0.85;
  m.specularIntensity = 0.25;
  m.backFaceCulling = false;
  m.twoSidedLighting = false;
  m.maxSimultaneousLights = 2;
  new Soft(m, sway, reach, 'clamp(worldPos.y * 0.35, 0.0, 1.0)');
  return m;
}

/** Sets out one plant many times. `rows`: [x, y, z, turn, size, tint], in the animal's frame. */
export function plant(mesh, rows, warm = [1, 1, 1]) {
  const n = rows.length, M = new Float32Array(n * 16), C = new Float32Array(n * 4);
  const q = new Quaternion(), s = new Vector3(), p = new Vector3(), m = new Matrix();
  rows.forEach(([x, y, z, ry, k, tint], i) => {
    Quaternion.RotationYawPitchRollToRef(ry, 0, 0, q);
    Matrix.ComposeToRef(s.setAll(k) ?? s, q, p.set(x, y, z) ?? p, m);
    m.copyToArray(M, i * 16);
    C.set([tint * warm[0], tint * warm[1], tint * warm[2], 1], i * 4);
  });
  mesh.thinInstanceSetBuffer('matrix', M, 16, true);
  mesh.thinInstanceSetBuffer('color', C, 4, true);
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
}

/** A person 1.75 m tall, as a dark cut-out that turns to face you. */
export function createPerson(scene, parent, at) {
  const m = MeshBuilder.CreatePlane('person', { width: 0.7, height: 1.75 }, scene);
  m.parent = parent;
  m.position.set(at[0], 0.875, at[1]);
  m.billboardMode = Mesh.BILLBOARDMODE_Y;
  const mat = new PBRMaterial('person', scene);
  mat.unlit = true;
  mat.albedoColor = new Color3(0.72, 0.72, 0.68);
  const t = new Texture(`${BASE}tex/person.webp`, scene);
  t.anisotropicFilteringLevel = 4;
  t.hasAlpha = true;
  mat.albedoTexture = t;
  mat.useAlphaFromAlbedoTexture = true;
  mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  mat.alphaCutOff = 0.08;
  mat.backFaceCulling = false;
  mat.fogEnabled = false;
  new Soft(mat, { t: 0 }, 0);
  m.material = mat;
  covered(m);
  m.isPickable = false;
  m.setEnabled(false);
  return m;
}

/** The parts of a world every world has. `o`: { name, sky, below, sun, sunColor, sunPower, up, down, hemi, fog, fogDensity, exposure, contrast } */
export function createBase(scene, o) {
  const top = new TransformNode(`world-${o.name}`, scene);
  const sunDir = new Vector3(...o.sun).normalize();
  const sun = new DirectionalLight(`${o.name}-sun`, sunDir.scale(-1), scene);
  sun.diffuse = new Color3(...o.sunColor);
  sun.specular = sun.diffuse.scale(0.6);
  sun.intensity = o.sunPower;
  const hemi = new HemisphericLight(`${o.name}-sky`, new Vector3(0, 1, 0), scene);
  hemi.diffuse = new Color3(...o.up);
  hemi.groundColor = new Color3(...o.down);
  hemi.specular = Color3.Black();
  hemi.intensity = o.hemi;
  const floor = MeshBuilder.CreateDisc(`${o.name}-floor`, { radius: 12.5, tessellation: 32 }, scene);
  floor.rotation.x = Math.PI / 2;
  floor.bakeCurrentTransformIntoVertices();
  floor.isVisible = false;
  floor.parent = top;
  let dome = null;
  top.setEnabled(false);
  sun.setEnabled(false);
  hemi.setEnabled(false);
  floor.setEnabled(false);
  return {
    top, sun, hemi, floor, sunDir,
    loadSky() { dome = createSky(scene, o.sky, sunDir, new Color3(...o.below)); dome.parent = null; dome.setEnabled(top.isEnabled()); },
    setEnabled(on) {
      top.setEnabled(on);
      sun.setEnabled(on);
      hemi.setEnabled(on);
      floor.setEnabled(on);
      dome?.setEnabled(on);
    },
    light() {
      scene.fogMode = Scene.FOGMODE_EXP2;
      scene.fogColor.set(...o.fog);
      scene.fogDensity = o.fogDensity;
      const ip = scene.imageProcessingConfiguration;
      ip.exposure = o.exposure;
      ip.contrast = o.contrast;
      // Only this world's lights are on, and they are the ones every material sees.
    },
  };
}
export { Constants, model };
