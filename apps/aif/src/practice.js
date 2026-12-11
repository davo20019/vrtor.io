// The last step: the model's practice. A glass panel under the map shows what it writes at each
// stage of its training, and how its error fell.
import { Vector3 } from '@babylonjs/core';
import { makeSign } from './fx.js';
import { AMBER, BODY, DISPLAY, MIST, PAPER } from './theme.js';

export function createPractice(scene, mind) {
  const sign = makeSign(scene, 'practice', { w: 2.0, h: 0.62, px: 1400 });
  sign.mesh.position.set(0, 0.92, 2.0);
  sign.mesh.rotation.x = 0.16;
  const log = mind.info.log;
  return {
    mesh: sign.mesh,
    place(p, scale = 1) {
      sign.mesh.position.copyFrom(p);
      sign.mesh.scaling.setAll(scale);
    },
    show(step, text) {
      sign.draw((ctx, W, H) => {
        ctx.beginPath();
        ctx.roundRect(4, 4, W - 8, H - 8, 40);
        ctx.fillStyle = 'rgba(8,13,27,0.9)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(130,168,255,0.4)';
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `500 32px ${DISPLAY}`;
        ctx.fillStyle = AMBER;
        ctx.fillText(step === 0 ? 'Before any practice' : `After ${step.toLocaleString('en-US')} rounds`, 48, 44);
        ctx.font = `400 30px ${BODY}`;
        ctx.fillStyle = MIST;
        ctx.fillText('it writes:', 48, 92);
        ctx.font = `700 46px ${BODY}`;
        ctx.fillStyle = PAPER;
        const room = 860;
        let line = '';
        let y = 142;
        for (const w of text.split(' ')) {
          const next = line ? `${line} ${w}` : w;
          if (ctx.measureText(next).width > room && line) {
            ctx.fillText(line, 48, y);
            line = w;
            y += 60;
            if (y > H - 80) break;
          } else line = next;
        }
        if (y <= H - 80) ctx.fillText(line, 48, y);
        // How the error fell. Across is rounds, stretched at the start where it falls fastest.
        const x0 = 980;
        const x1 = W - 60;
        const y0 = 110;
        const y1 = H - 70;
        const last = log.at(-1)[0];
        const X = (s) => x0 + (Math.log(1 + s / 20) / Math.log(1 + last / 20)) * (x1 - x0);
        const Y = (l) => y1 - (l / 5.8) * (y1 - y0);
        ctx.font = `400 28px ${BODY}`;
        ctx.fillStyle = MIST;
        ctx.fillText('error', x0, 52);
        ctx.strokeStyle = 'rgba(160,190,255,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0, y1);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ff7d70';
        ctx.beginPath();
        for (const [s, l] of log) ctx.lineTo(X(s), Y(l));
        ctx.stroke();
        const here = log.find(([s]) => s === step) ?? log.at(-1);
        ctx.beginPath();
        ctx.arc(X(here[0]), Y(here[1]), 13, 0, 7);
        ctx.fillStyle = AMBER;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.font = `700 34px ${BODY}`;
        ctx.fillStyle = PAPER;
        ctx.textAlign = 'right';
        ctx.fillText(here[1].toFixed(2), x1, 48);
        ctx.font = `400 26px ${BODY}`;
        ctx.fillStyle = MIST;
        ctx.fillText('rounds of practice', x1, y1 + 14);
      });
    },
    setEnabled: (on) => sign.mesh.setEnabled(on),
  };
}
export const HERE = Vector3;
