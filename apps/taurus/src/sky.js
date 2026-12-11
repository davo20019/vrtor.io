// The sky over the valley: black, with the Sun and the Earth where they stood. No stars: the sunlit ground is so bright
// that neither the crew's eyes nor their cameras could see them.
import { Constants, Effect, MeshBuilder, ShaderMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core';

const FAR = 400;
const vertex = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUv;
void main() { vUv = uv * 2.0 - 1.0; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
Effect.ShadersStore.skySunVertexShader = vertex;
Effect.ShadersStore.skyEarthVertexShader = vertex;
// The Sun's disc is half a degree wide; the rest is the glare in your eye.
Effect.ShadersStore.skySunFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform float span;
void main() {
  float r = length(vUv) * span;
  float disc = smoothstep(0.30, 0.24, r);
  float glare = 1.25 / (1.0 + pow(r / 0.95, 2.3)) + 0.16 * exp(-r / 3.2);
  float edge = smoothstep(1.0, 0.45, length(vUv));
  float c = max(disc, glare * edge);
  gl_FragColor = vec4(vec3(1.0, 0.985, 0.95) * c, 1.0);
}`;
Effect.ShadersStore.skyEarthFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform vec3 sun;
uniform vec3 toEye;
uniform vec3 across;
uniform vec3 upward;
uniform vec3 ax;
uniform vec3 ay;
uniform vec3 az;
uniform float expose;
uniform sampler2D day;
void main() {
  vec2 p = vUv * 1.06;
  float r = length(p);
  float px = fwidth(r);
  if (r > 1.0 + 2.0 * px) discard;
  vec2 q = r > 0.999 ? p * 0.999 / r : p;
  vec3 n = normalize(across * q.x + upward * q.y + toEye * sqrt(max(0.0, 1.0 - dot(q, q))));
  vec3 b = vec3(dot(n, ax), dot(n, ay), dot(n, az));
  float ua = atan(b.y, b.x) / 6.2831853 + 0.5, ub = fract(ua + 0.5) - 0.5;
  vec2 uv = vec2(fwidth(ua) < fwidth(ub) + 1e-4 ? ua : ub, asin(clamp(b.z, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec3 c = texture2D(day, uv).rgb;
  c *= c;
  float s = dot(n, sun);
  float lit = max(s, 0.0) * smoothstep(-0.03, 0.12, s);
  float rim = 1.0 - max(dot(n, toEye), 0.0);
  vec3 col = c * lit * vec3(1.0, 1.0, 1.02) * 0.9 + vec3(0.10, 0.20, 0.42) * lit * (0.16 + 0.8 * pow(rim, 3.0));
  col *= expose;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  float a = smoothstep(1.0 + px, 1.0 - px, r);
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)) * a, a);
}`;

export function createSky(scene) {
  const root = new TransformNode('sky', scene);
  const facing = (mesh, dir) => {
    mesh.position.copyFrom(dir).scaleInPlace(FAR);
    mesh.lookAt(mesh.position.scale(2));
  };
  const plane = (name, frag, uniforms, samplers) => {
    const m = MeshBuilder.CreatePlane(name, { size: 1 }, scene);
    m.isPickable = false;
    m.parent = root;
    m.alwaysSelectAsActiveMesh = true;
    m.renderingGroupId = 0;
    m.isSky = true;
    const mat = new ShaderMaterial(name, scene, { vertex: frag, fragment: frag }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', ...uniforms], samplers, needAlphaBlending: true });
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    m.material = mat;
    return [m, mat];
  };
  const SPAN = 15;
  const [sunMesh, sunMat] = plane('sun', 'skySun', ['span'], []);
  sunMat.alphaMode = Constants.ALPHA_ONEONE;
  sunMat.setFloat('span', SPAN);
  sunMesh.scaling.setAll(2 * FAR * Math.tan((SPAN * Math.PI) / 180));
  const [earth, earthMat] = plane('earth', 'skyEarth', ['sun', 'toEye', 'across', 'upward', 'ax', 'ay', 'az', 'expose'], ['day']);
  earthMat.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  const day = new Texture(`${import.meta.env.BASE_URL}textures/earth.jpg`, scene, { invertY: true });
  day.wrapV = Texture.CLAMP_ADDRESSMODE;
  earthMat.setTexture('day', day);
  const v3 = (a) => new Vector3(a[0], a[1], a[2]);
  return {
    root, earth,
    aim(site) {
      const sun = v3(site.sun), e = v3(site.earth);
      facing(sunMesh, sun);
      facing(earth, e);
      earth.scaling.setAll(2 * FAR * Math.tan(((site.earthDeg / 2) * Math.PI) / 180) * 1.06);
      const right = Vector3.Cross(Vector3.Up(), e).normalize(), up = Vector3.Cross(e, right).normalize();
      earthMat.setVector3('sun', sun);
      earthMat.setVector3('toEye', e.scale(-1));
      earthMat.setVector3('across', right);
      earthMat.setVector3('upward', up);
      site.earthAxes.forEach((r, i) => earthMat.setVector3(['ax', 'ay', 'az'][i], v3(r)));
    },
    update(head, exposure) {
      root.position.copyFrom(head);
      earthMat.setFloat('expose', 0.9 * Math.min(1.4, exposure / 3));
    },
  };
}
