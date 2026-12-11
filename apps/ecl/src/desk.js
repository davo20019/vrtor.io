// The headset's controls: a small desk at your waist with the clock, a time line and buttons.
import { AdvancedDynamicTexture, Button, Control, Rectangle, Slider, TextBlock } from '@babylonjs/gui';
import { MeshBuilder } from '@babylonjs/core';

const W = 1280, H = 640;
const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/** `on`: { play(), rate(), step(-1 | 1), seekLine(x), glasses(), low(), big(), here() } */
export function createDesk(scene, on) {
  const plane = MeshBuilder.CreatePlane('desk', { width: 0.60, height: 0.30 }, scene);
  plane.renderingGroupId = 2;
  plane.setEnabled(false);
  let ui = null, parts = null;
  function build() {
    ui = AdvancedDynamicTexture.CreateForMesh(plane, W, H, true, false, true);
    ui.anisotropicFilteringLevel = 8;
    const bg = new Rectangle('desk-bg');
    bg.thickness = 3;
    bg.cornerRadius = 36;
    bg.color = 'rgba(255,181,74,0.5)';
    bg.background = 'rgba(10,11,16,0.94)';
    ui.addControl(bg);
    const text = (x, y, w, size, color, weight = 'normal', align = 'left') => {
      const t = new TextBlock();
      Object.assign(t, { fontFamily: FONT, fontSize: size, fontWeight: weight, color, left: x, top: y, width: `${w}px`, height: `${size * 1.4}px` });
      t.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
      t.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
      t.textHorizontalAlignment = align === 'left' ? Control.HORIZONTAL_ALIGNMENT_LEFT : Control.HORIZONTAL_ALIGNMENT_RIGHT;
      bg.addControl(t);
      return t;
    };
    const time = text(44, 20, 500, 54, '#ffb54a', '700');
    const word = text(536, 28, 700, 44, '#f4f1ea', '600', 'right');
    const more = text(44, 100, 1192, 34, '#c9c4ba');
    const button = (x, y, w, label, run) => {
      const b = Button.CreateSimpleButton(`desk-${label}`, label);
      Object.assign(b, { width: `${w}px`, height: '108px', left: x, top: y, cornerRadius: 30, thickness: 2, color: '#f4f1ea', background: 'rgba(255,255,255,0.10)', fontFamily: FONT, fontSize: 36, fontWeight: '600' });
      b.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
      b.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
      b.onPointerUpObservable.add(run);
      b.pointerEnterAnimation = () => { b.alpha = 0.8; };
      b.pointerOutAnimation = () => { b.alpha = 1; };
      b.mark = (v) => { b.background = v ? '#ffb54a' : 'rgba(255,255,255,0.10)'; b.color = v ? '#14100a' : '#f4f1ea'; };
      bg.addControl(b);
      return b;
    };
    const slider = new Slider('desk-time');
    Object.assign(slider, { minimum: 0, maximum: 1, width: '1192px', height: '64px', top: 160, barOffset: '24px', thumbWidth: '40px', isThumbCircle: true, color: '#ffb54a', background: 'rgba(255,255,255,0.25)', borderColor: 'transparent' });
    slider.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
    let mine = false;
    slider.onValueChangedObservable.add((v) => { if (!mine) on.seekLine(v); });
    bg.addControl(slider);
    const y1 = 250, y2 = 388;
    button(44, y1, 270, 'Moment back', () => on.step(-1));
    const play = button(338, y1, 200, 'Play', on.play);
    const rate = button(562, y1, 300, 'Real time', on.rate);
    button(886, y1, 350, 'Next moment', () => on.step(1));
    const specs = button(44, y2, 270, 'Glasses', on.glasses);
    const low = button(338, y2, 370, 'Lower the Sun', on.low);
    const big = button(732, y2, 230, 'Sun 10x', on.big);
    button(986, y2, 250, 'Desk here', on.here);
    const note = text(44, 528, 1192, 32, '#ffd27a');
    note.text = 'Never do this with your own eyes: use eclipse glasses, except in totality.';
    parts = { time, word, more, play, rate, specs, low, big, set(x) { mine = true; slider.value = x; mine = false; } };
  }
  return {
    plane,
    set(d) {
      if (!parts) return;
      parts.time.text = d.clock;
      parts.word.text = d.state;
      parts.more.text = `Sun covered ${d.covered}      Daylight left: ${d.light}      Air, at a guess: ${d.air}`;
      parts.play.textBlock.text = d.playing ? 'Pause' : 'Play';
      parts.rate.textBlock.text = d.rate === 'Paused' ? 'Speed' : d.rate;
      parts.play.mark(d.playing);
      parts.specs.mark(d.glasses);
      parts.low.mark(d.low);
      parts.big.mark(d.big);
      parts.set(d.x);
    },
    /** In front of you, at your waist, tilted up to your eyes. */
    place(head, yaw) {
      if (!ui) build();
      plane.position.set(head.x + Math.sin(yaw) * 0.58, head.y - 0.55, head.z + Math.cos(yaw) * 0.58);
      plane.rotation.set((44 * Math.PI) / 180, yaw, 0);
      plane.setEnabled(true);
    },
    hide() { plane.setEnabled(false); },
  };
}
