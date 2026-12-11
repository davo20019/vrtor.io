// The sound wall: what you hear, and what you say, drawn in lights as their spectrogram (time across, pitch up).
// At rest a slow wave crosses it. It is a picture to compare, not a score.
import { Effect, RawTexture, ShaderMaterial, MeshBuilder, Texture, Constants } from '@babylonjs/core';
import { COLS, BANDS } from './sonogram.js';

Effect.ShadersStore.soundWallVertexShader = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; varying vec2 vUV; void main() { vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
Effect.ShadersStore.soundWallFragmentShader = `
precision highp float;
varying vec2 vUV; uniform sampler2D sound; uniform float time, shown, split, headA, headB; uniform vec2 cells;
vec3 ramp(float v) {
  vec3 a = vec3(.30, .075, .02), b = vec3(.95, .36, .08), c = vec3(1., .72, .30), d = vec3(1., .95, .82);
  return v < .4 ? mix(a, b, v / .4) : v < .75 ? mix(b, c, (v - .4) / .35) : mix(c, d, (v - .75) / .25);
}
vec3 cool(float v) {
  vec3 a = vec3(.02, .10, .10), b = vec3(.12, .48, .44), c = vec3(.42, .82, .72), d = vec3(.93, 1., .96);
  return v < .4 ? mix(a, b, v / .4) : v < .75 ? mix(b, c, (v - .4) / .35) : mix(c, d, (v - .75) / .25);
}
void main() {
  vec2 g = vUV * cells, id = floor(g), p = fract(g) - .5;
  vec2 at = (id + .5) / cells;
  // how many of the screen's pixels a cell covers: from far off, the gaps between cells blur away
  float w = clamp(max(fwidth(g.x), fwidth(g.y)), .02, 1.5);
  vec2 q = abs(p) - vec2(.30, .34);
  // each light's edge a pixel soft, and the gaps given up while they are still two pixels wide: sharper, they crawl
  float tile = 1. - smoothstep(-w, w, length(max(q, 0.)) - .09);
  tile = mix(tile, .62, smoothstep(.2, .55, w));
  // at rest
  float y = at.y - .5, wave = 0.;
  for (int k = 0; k < 3; k++) {
    float f = float(k);
    float h = (.17 - .04 * f) * sin(at.x * (5.2 + 2.3 * f) + time * (.45 + .16 * f) + f * 1.9) * sin(at.x * 3.1416);
    wave = max(wave, (.62 - .17 * f) * smoothstep(.075, .0, abs(y - h)));
  }
  float v = 0., mine = 0.;
  if (split > .5) {
    mine = step(at.y, .5);
    float yy = mine > .5 ? at.y / .485 : (at.y - .515) / .485;
    v = yy > 0. && yy < 1. ? texture2D(sound, vec2(at.x, mine > .5 ? yy * .5 : .5 + yy * .5)).r : 0.;
  } else v = texture2D(sound, vec2(at.x, .5 + at.y * .5)).r;
  float head = mine > .5 ? headB : headA;
  v *= step(at.x, head);
  float line = head < .999 && head > .001 ? smoothstep(1.2 / cells.x, 0., abs(at.x - head)) * .5 : 0.;
  v = max(v, line);
  v = v * v * (3. - 2. * v);
  vec3 lit = (mine > .5 ? cool(v) : ramp(v)) * smoothstep(.05, .3, v);
  vec3 rest = ramp(wave) * smoothstep(.0, .35, wave) * .55;
  vec3 c = mix(rest, lit, shown);
  gl_FragColor = vec4(vec3(.011, .009, .008) + tile * (vec3(.026, .021, .018) + c), 1.);
}`;

export function createWall(scene, { width, height, position }) {
  const mesh = MeshBuilder.CreatePlane('sound wall', { width, height }, scene);
  mesh.position.copyFrom(position); mesh.isPickable = false;
  const data = new Uint8Array(COLS * BANDS * 2 * 4);
  const texture = RawTexture.CreateRGBATexture(data, COLS, BANDS * 2, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_UNSIGNED_BYTE);
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  const mat = new ShaderMaterial('sound wall', scene, { vertex: 'soundWall', fragment: 'soundWall' }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'time', 'shown', 'split', 'headA', 'headB', 'cells'], samplers: ['sound'] });
  mat.setTexture('sound', texture); mat.setVector2('cells', { x: 104, y: 42 });
  mesh.material = mat;
  let time = 0, shown = 0, want = 0, split = 0, idle = 0, moving = true;
  const track = { example: { head: 1, source: null, sound: null }, mine: { head: 1, source: null, sound: null } };
  let span = 1.2, dirty = false;
  const row = (name, b) => (name === 'example' ? BANDS + b : b);
  function column(name, x, levels) {
    for (let b = 0; b < BANDS; b++) { const i = 4 * (row(name, b) * COLS + x); data[i] = levels ? levels[b] : 0; data[i + 3] = 255; }
    dirty = true;
  }
  function draw(name) {
    const t = track[name];
    for (let x = 0; x < COLS; x++) column(name, x, t.sound?.at((x + 0.5) / COLS * span) ?? null);
  }
  function fit() {
    const next = Math.max(1, ...Object.values(track).map((t) => (t.sound?.seconds ?? 0) * 1.04));
    if (next !== span) { span = next; draw('example'); draw('mine'); }
  }
  // Live: one column at a time, eight seconds across.
  let live = null;
  return {
    mesh,
    /** Shows a sound (from sonogram.js); `player`, the <audio> playing it, moves its line across. */
    show(name, sound, player) {
      const t = track[name]; t.sound = sound; t.source = player ?? null; t.head = player ? 0 : 1;
      if (name === 'mine') live = null;
      fit(); draw(name); want = 1; idle = 0;
    },
    /** Follows `player` over what that track already shows. */
    follow(name, player) { if (track[name].sound) { track[name].source = player; want = 1; idle = 0; } },
    live(read) { live = { read, from: time }; track.mine.sound = null; track.mine.source = null; draw('mine'); track.mine.head = 0; want = 1; idle = 0; },
    endLive() { if (live) { live = null; track.mine.head = 1; } },
    clear(name) { const t = track[name]; t.sound = null; t.source = null; t.head = 1; if (name === 'mine') live = null; draw(name); fit(); },
    rest() { want = 0; },
    split(on) { split = on ? 1 : 0; },
    still(on) { moving = !on; },
    update(dt, busy) {
      if (moving) time += dt; else if (live) time += dt;
      for (const t of Object.values(track)) {
        const p = t.source;
        if (!p) continue;
        if (p.ended || (p.paused && p.currentTime > 0)) { t.source = null; t.head = 1; } else t.head = Math.min(1, p.currentTime / span);
      }
      if (live) {
        const x = Math.min(COLS - 1, Math.floor((time - live.from) / 8 * COLS));
        const to = Math.max(1, x);
        column('mine', x, live.read(BANDS)); track.mine.head = to / COLS;
      }
      // With nothing to compare, the wall goes back to rest after a while.
      idle = busy || live || split ? 0 : idle + dt;
      if (idle > 7) want = 0;
      shown += Math.sign(want - shown) * Math.min(Math.abs(want - shown), dt * 2.5);
      if (dirty) { texture.update(data); dirty = false; }
      mat.setFloat('time', time); mat.setFloat('shown', shown); mat.setFloat('split', split);
      mat.setFloat('headA', track.example.head); mat.setFloat('headB', track.mine.head);
    },
  };
}
