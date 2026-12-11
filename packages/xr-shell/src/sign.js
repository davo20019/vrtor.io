// A sign that belongs to the place: the label on the wall beside a painting, or a tilted panel on a post. Unlike the
// card it is part of the room: it has one spot, things stand in front of it, and it's there to be walked up to.
import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import { AdvancedDynamicTexture, Button, Control, Rectangle, StackPanel, TextBlock } from '@babylonjs/gui';

/** Layout width in pixels; the texture is drawn SCALE times larger. */
const W = 1024, SCALE = 1.5, PAD = 64;
const SANS = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const px = (n) => `${Math.round(n * SCALE)}px`;

/** `text` broken into lines no wider than `room` (layout pixels) in `font`. */
let pen = null;
function lines(text, font, room) {
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = font;
  const out = [];
  for (const word of text.split(/\s+/)) {
    const longer = out.length ? `${out[out.length - 1]} ${word}` : word;
    if (out.length && pen.measureText(longer).width <= room) out[out.length - 1] = longer;
    else out.push(word);
  }
  return out;
}

/**
 * A sign `width` metres wide. Its `root` goes where it hangs: the sign's middle on the wall, or, with `stand`, the foot
 * of its post on the floor; unturned it faces -z. `bright` is how lit its paper is (0 to 1), for a dark room.
 * `set({ kicker, title, body, fact, actions: [{ label, onClick }] })` writes it. It starts hidden: `setEnabled(true)`.
 */
export function createSign(scene, { name = 'sign', width = 0.55, stand = false, bright = 0.85, content }) {
  const root = new TransformNode(name, scene);
  const text = W - 2 * PAD;
  const parts = [];      // [text, size, weight, family, color, space before]
  const add = (t, size, weight, family, color, before) => t && parts.push({ rows: lines(t, `${weight} ${size}px ${family}`, text * 0.97), size, weight, family, color, before });
  add(content.kicker, 28, '600', SANS, '#8a5a0c', 0);
  add(content.title, 64, '700', SERIF, '#1b1814', 10);
  add(content.body, 36, '400', SANS, '#2a2620', 22);
  add(content.fact, 32, '400', SANS, '#6a5f50', 22);
  const tall = (p) => p.before + p.rows.length * p.size * 1.34;
  const actions = content.actions ?? [];
  const H = Math.round(PAD + parts.reduce((n, p) => n + tall(p), 0) + (actions.length ? 128 : 0) + PAD * 0.8);
  const height = (width * H) / W;

  const face = new TransformNode(`${name}-face`, scene);
  face.parent = root;
  const dark = new StandardMaterial(`${name}-edge`, scene);
  dark.diffuseColor = Color3.FromHexString('#2a2724');
  dark.specularColor = Color3.FromHexString('#1a1a1a');
  dark.emissiveColor = Color3.FromHexString('#0c0b0a');
  if (stand) {
    face.position.y = 1.06;
    face.rotation.x = 0.62;
    const post = MeshBuilder.CreateCylinder(`${name}-post`, { height: 1.04, diameter: 0.045, tessellation: 20 }, scene);
    post.position.set(0, 0.52, 0.03);
    const foot = MeshBuilder.CreateCylinder(`${name}-foot`, { height: 0.016, diameter: 0.34, tessellation: 40 }, scene);
    foot.position.set(0, 0.008, 0.03);
    for (const m of [post, foot]) {
      m.parent = root;
      m.material = dark;
      m.isPickable = false;
    }
  }
  const board = MeshBuilder.CreateBox(`${name}-board`, { width: width + 0.006, height: height + 0.006, depth: 0.006 }, scene);
  board.material = dark;
  board.isPickable = false;
  board.parent = face;
  board.position.z = -0.003;
  const mesh = MeshBuilder.CreatePlane(`${name}-sign`, { width, height }, scene);
  mesh.parent = face;
  mesh.position.z = -0.008;

  const ui = AdvancedDynamicTexture.CreateForMesh(mesh, W * SCALE, Math.round(H * SCALE), true, false, true);
  ui.anisotropicFilteringLevel = 16;
  ui.level = bright;
  const paper = new Rectangle(`${name}-paper`);
  paper.thickness = 0;
  paper.background = '#f3ede0';
  ui.addControl(paper);
  const stack = new StackPanel(`${name}-text`);
  stack.width = px(text);
  stack.top = px(PAD);
  stack.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
  paper.addControl(stack);
  for (const p of parts) {
    const t = new TextBlock();
    t.text = p.rows.join('\n');
    t.fontFamily = p.family;
    t.fontSize = p.size * SCALE;
    t.fontWeight = p.weight;
    t.color = p.color;
    t.height = px(tall(p));
    // Babylon's line is as tall as the page's CSS makes it: brought to 1.34 of the letters' size.
    t.lineSpacing = `${Math.round(p.size * SCALE * 1.34 - scene.getEngine().getFontOffset(`${p.weight} ${p.size * SCALE}px ${p.family}`).height)}px`;
    t.textHorizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    t.paddingTop = px(p.before);
    t.textVerticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
    stack.addControl(t);
  }
  if (actions.length) {
    const row = new StackPanel(`${name}-actions`);
    row.isVertical = false;
    row.height = px(96);
    row.verticalAlignment = Control.VERTICAL_ALIGNMENT_BOTTOM;
    row.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    row.left = px(PAD);
    row.top = px(-PAD * 0.8);
    paper.addControl(row);
    for (const a of actions) {
      const b = Button.CreateSimpleButton(`${name}-${a.label}`, a.label);
      b.width = px(Math.max(250, a.label.length * 19 + 80));
      b.height = px(92);
      b.cornerRadius = 46 * SCALE;
      b.thickness = 0;
      b.background = '#1f3a3a';
      b.color = '#ffffff';
      b.fontFamily = SANS;
      b.fontSize = 34 * SCALE;
      b.fontWeight = '600';
      b.onPointerEnterObservable.add(() => (b.background = '#b06f06'));
      b.onPointerOutObservable.add(() => (b.background = '#1f3a3a'));
      let armed = false;
      b.onPointerDownObservable.add(() => (armed = true));
      b.onPointerUpObservable.add(() => {
        if (armed) a.onClick();
        armed = false;
      });
      row.addControl(b);
    }
  }
  root.setEnabled(false);
  return {
    root,
    mesh,
    width,
    height,
    setEnabled: (on) => root.setEnabled(on),
  };
}
