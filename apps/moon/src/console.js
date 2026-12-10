// The headset's time control: a small desk at your waist with the clock, the distances, a time line and buttons.
import { AdvancedDynamicTexture, Button, Control, Ellipse, Rectangle, Slider, TextBlock } from '@babylonjs/gui';
import { MeshBuilder } from '@babylonjs/core';
import { END, START, clock } from './flight.js';
import { MOMENTS } from './content.js';

const W = 1280, H = 520;
const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/** `on`: { play(), slower(), faster(), step(-1 | 1), seek(t), lens(), names() } */
export function createConsole(scene, on) {
  const plane = MeshBuilder.CreatePlane('console', { width: 0.64, height: 0.26 }, scene);
  plane.renderingGroupId = 2;
  plane.setEnabled(false);
  const ui = AdvancedDynamicTexture.CreateForMesh(plane, W, H, true, false, true);
  ui.anisotropicFilteringLevel = 8;
  const bg = new Rectangle('console-bg');
  bg.thickness = 3;
  bg.cornerRadius = 36;
  bg.color = 'rgba(255,176,32,0.45)';
  bg.background = 'rgba(8,9,13,0.92)';
  ui.addControl(bg);
  const text = (x, y, w, size, color, weight = 'normal', align = 'left') => {
    const t = new TextBlock();
    t.fontFamily = FONT;
    t.fontSize = size;
    t.fontWeight = weight;
    t.color = color;
    t.left = x;
    t.top = y;
    t.width = `${w}px`;
    t.height = `${size * 1.4}px`;
    t.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    t.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
    t.textHorizontalAlignment = align === 'left' ? Control.HORIZONTAL_ALIGNMENT_LEFT : Control.HORIZONTAL_ALIGNMENT_RIGHT;
    bg.addControl(t);
    return t;
  };
  const time = text(44, 22, 800, 50, '#ffb020', '700');
  const rate = text(836, 28, 400, 40, '#f4f1ea', '600', 'right');
  const moon = text(44, 106, 620, 34, '#f4f1ea');
  const earth = text(44, 152, 620, 34, '#f4f1ea');
  const speed = text(676, 106, 560, 34, '#c9c4ba', 'normal', 'right');
  const size = text(676, 152, 560, 34, '#c9c4ba', 'normal', 'right');

  const slider = new Slider('console-time');
  slider.minimum = START;
  slider.maximum = END;
  slider.width = '1190px';
  slider.height = '56px';
  slider.top = 226;
  slider.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
  slider.barOffset = '22px';
  slider.thumbWidth = '36px';
  slider.isThumbCircle = true;
  slider.color = '#ffb020';
  slider.background = 'rgba(255,255,255,0.25)';
  slider.borderColor = 'transparent';
  let mine = false;
  slider.onValueChangedObservable.add((v) => { if (!mine) on.seek(v); });
  for (const m of MOMENTS) {
    const dot = new Ellipse();
    dot.width = '12px';
    dot.height = '12px';
    dot.thickness = 0;
    dot.background = '#ffffff';
    dot.isHitTestVisible = false;
    dot.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    dot.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
    dot.left = 45 + 18 + ((m.t - START) / (END - START)) * (1190 - 36) - 6;
    dot.top = 290;
    bg.addControl(dot);
  }
  bg.addControl(slider);

  const buttons = [];
  const button = (x, w, label, run) => {
    const b = Button.CreateSimpleButton(`console-${label}`, label);
    b.width = `${w}px`;
    b.height = '112px';
    b.left = x;
    b.top = 372;
    b.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    b.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
    b.cornerRadius = 30;
    b.thickness = 2;
    b.color = '#f4f1ea';
    b.background = 'rgba(255,255,255,0.10)';
    b.fontFamily = FONT;
    b.fontSize = 36;
    b.fontWeight = '600';
    b.onPointerUpObservable.add(run);
    b.pointerEnterAnimation = () => { b.background = 'rgba(255,255,255,0.24)'; };
    b.pointerOutAnimation = () => { b.background = b.on ? '#ffb020' : 'rgba(255,255,255,0.10)'; };
    bg.addControl(b);
    buttons.push(b);
    return b;
  };
  const defs = [['‹ Moment', 196, () => on.step(-1)], ['Play', 178, on.play], ['Slower', 168, on.slower], ['Faster', 168, on.faster], ['Moment ›', 196, () => on.step(1)], ['Lens 1x', 148, on.lens]];
  let x = 44;
  const [, play, , , , lens] = defs.map(([l, w, f]) => { const b = button(x, w, l, f); x += w + 27; return b; });
  play.on = true;
  play.background = '#ffb020';
  play.color = '#14100a';

  return {
    plane, ui,
    set(d) {
      time.text = clock(d.t);
      rate.text = d.rateText;
      moon.text = `Moon  ${d.moon}`;
      earth.text = `Earth  ${d.earth}`;
      speed.text = d.speed;
      size.text = d.size;
      play.textBlock.text = d.playing ? 'Pause' : 'Play';
      lens.textBlock.text = `Lens ${d.zoom}x`;
      mine = true;
      slider.value = d.t;
      mine = false;
    },
    /** In front of you, at your waist, tilted up to your eyes. */
    place(head) {
      plane.position.set(head.x, head.y - 0.52, head.z + 0.62);
      plane.rotation.set((42 * Math.PI) / 180, 0, 0);
      plane.setEnabled(true);
    },
    hide() { plane.setEnabled(false); },
  };
}
