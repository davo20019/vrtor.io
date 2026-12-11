// The visit: the pyramid told as one walk of about ten minutes, from the dark before sunrise to the places nobody has
// ever stood. Each scene puts you somewhere, sets the hour and the century, and says a few short lines, shown as
// captions. Nothing hurries you: a scene waits, when it has said its lines, until you go on,
// and you can go on before.
//
// What each line says is sourced in assets-src/giza/refs (survey.md, entrance.md, above-kings.md, visit.md).
import { ENTRANCE, KING, NEIGHBOURS, S, casingHalf } from './survey.js';

/** Words read a second, and the pause after a line. */
const WORDS = 2.5;
const PAUSE = 1.4;
/** Where the visit ends, east of the entrance. */
const X_END = ENTRANCE.x + 30;

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v) => Math.max(0, Math.min(1, v));
/** The platform's way up the north face, t from 0 to 1: [x, y, z] of its deck. */
export function lift(t) {
  const y = t * (S.levels[201] + 0.4);
  return [-26 * (1 - t) ** 1.5, y - S.pavement.thick * (1 - t), casingHalf(Math.max(0, y)) + 3.1];
}
const LIFT_SECONDS = 52;

/** The scenes, in order. `app` (main.js) carries out what they ask. */
export function scenes({ harbour, extra }) {
  return [
    {
      id: 'dark', title: 'Before sunrise', next: 'Step onto the platform',
      stand: [-20, -0.53, 152], at: [-8, 46, 60], hour: 5.6, sound: 'outside',
      lines: [
        'Giza, a little before sunrise. The darkness in front of you is the tomb of King Khufu.',
        'It holds about 2.3 million blocks of stone. When it was finished, nothing people had built stood taller, and for nearly four thousand years nothing would.',
        'Walk up and put your hand on it, if you like. Then we go to the top.',
      ],
    },
    {
      id: 'lift', title: 'Up the north face', next: 'Skip to the top',
      stand: lift(0), at: [8, 30, 40], hour: 5.6, sound: 'high', ride: true,
      lines: [
        'Every step you pass is one course of blocks. There are more than 200. The first is as high as your chest.',
        'To your left, as you face the stone: two pairs of giant blocks, leaning together like a roof. They guard the doorway Khufu’s builders left, 17 metres up.',
        'In 2023 a corridor was confirmed right behind them, sealed for 4,500 years. We will go there.',
        'Look east. The sun is coming up over the Nile.',
      ],
      update(t, app) {
        const k = smooth(clamp(t / LIFT_SECONDS));
        app.ride(lift(k));
        app.setHour(5.6 + 0.85 * k);
        if (t > LIFT_SECONDS + 1) app.next();
      },
    },
    {
      id: 'top', title: 'The top', next: 'Turn back 4,600 years',
      stand: [-1.9, S.levels[201], -2.6], at: [NEIGHBOURS[0].centre[0], 90, NEIGHBOURS[0].centre[1]], hour: 6.45, sound: 'high',
      lines: [
        'You are 137 metres up. Climbing up here has been forbidden for decades.',
        'That is the pyramid of Khufu’s son, Khafre, with the last of its smooth casing still on its peak. Beyond it, his grandson Menkaure’s.',
        'This pyramid wore the same casing once, white from top to bottom. Let us see it put on.',
      ],
      update(t, app) { app.setHour(6.45 + Math.min(0.9, t * 0.012)); },
    },
    {
      id: 'rise', title: 'Twenty-odd years in half a minute', next: 'Go down to the harbour',
      stand: [152, -0.53, 154], at: [0, 52, 10], hour: 7, era: 'built', sound: 'outside',
      lines: [
        'About 2600 BC. Nothing stands here yet but rock.',
        'Block by block, a course at a time: for twenty-odd years they set one every few minutes, every working day. How the ramps ran, nobody knows.',
        'The white stone came by boat. We have the logbook of one of the crews: an inspector named Merer wrote it on papyrus, and it was found in 2013. It is the oldest written papyrus known.',
        'Last, the masons came down again from the top, dressing the casing smooth as they came. It shone.',
      ],
      enter(app) { app.setRise(0, null); },
      update(t, app) {
        const core = smooth(clamp((t - 4) / 24));
        const dress = clamp((t - 29) / 9);
        app.setRise(core * S.apex, dress > 0 ? S.apex * (1 - smooth(dress)) : null);
        // Days go over as it grows: four of them, each from sunrise to sunset.
        const day = clamp((t - 4) / 34) * 4;
        app.setHour(t < 38 ? 6.5 + (Math.min(day, 3.999) % 1) * 11 : 17.2);
      },
      leave(app) { app.setRise(null, null); },
    },
    {
      id: 'ship', title: 'The king’s ship', next: 'Follow him inside',
      stand: harbour.stand, at: harbour.at, hour: 17.4, era: 'built', sound: 'river',
      lines: [
        'The harbour below the plateau, the evening of a royal burial.',
        'The deck under your feet is real. Khufu’s ship was found in 1954 in a pit beside the pyramid, in 1,224 pieces. It is cedar, 43 metres long, its planks sewn together with rope.',
        'Nobody wrote down his funeral. We know only that he had this ship, and where they meant to take him.',
      ],
    },
    {
      id: 'gallery', title: 'The Grand Gallery', next: 'On to the King’s Chamber', torch: 4.5,
      stand: [7.28, 24.32, 35.9], at: [7.27, 29.5, 24], era: 'built', sound: 'torch',
      lines: [
        'You have come up a passage barely a metre high, bent double, and now you can stand. Lift your torch.',
        'The ceiling is eight and a half metres over you. The walls close in seven times as they rise, a hand’s width each time.',
        'It climbs 47 metres. Walk up it, as they did.',
      ],
    },
    {
      id: 'king', title: 'The King’s Chamber', next: 'Climb above the ceiling', torch: 8,
      stand: [5.4, KING.floor, KING.north - 1.6], at: [KING.west + 1.0, KING.floor + 0.8, (KING.north + KING.south) / 2 + 0.6], era: 'built', sound: 'torch',
      lines: [
        'Every wall, the floor and the ceiling are granite, brought 800 kilometres down the Nile from Aswan.',
        'At the far end is the coffer. It is wider than the passage you came by, so it was set here before the roof went on.',
        'No lid, no body and no treasure were ever recorded. There is not one word carved on the walls.',
        'But there is writing in this pyramid. It is above your head.',
      ],
    },
    {
      id: 'marks', title: 'The hidden rooms', next: 'See what lies behind the stone', torch: 1.6, if: 'campbell',
      ...extra.campbell, era: 'built', sound: 'torch',
      lines: [
        'Five low rooms are stacked above the king’s ceiling, to take the weight. This is the highest. Visitors are never let in.',
        'Nobody was meant to see it, so nobody cleaned it. The red paint is the builders’ own: levelling lines, and the names of the gangs who dragged the blocks.',
        'One mark names the king. In the oval ring: Khufu. There is no surer sign whose pyramid this is.',
      ],
    },
    {
      id: 'muons', title: 'What lies behind the stone', next: 'Go where nobody has been',
      stand: [75, -0.53, 185], at: [0, 46, 0], hour: 18.75, seeThrough: true, sound: 'space',
      lines: [
        'Particles made high in the air rain down on us day and night. About one a second is passing through your hand.',
        'Stone stops some of them. Count those that come out underneath, for months, and you can see inside a pyramid.',
        'That is how the blue spaces were found: in 2016 a corridor behind the great gables, and in 2017 a void at least 30 metres long. What the big one is, nobody knows.',
      ],
    },
    {
      id: 'corridor', title: 'The sealed corridor', next: 'Back to the daylight', torch: 1.5, if: 'corridor',
      ...extra.corridor, sound: 'torch',
      lines: [
        'No one has stood where you are standing since the builders closed it. All that has been in here is a thin camera, pushed through a joint in the stone.',
        'It is nine metres long and leads nowhere. Perhaps it spreads the weight over the door. Perhaps something is behind that far wall.',
      ],
    },
    {
      id: 'end', title: 'Sunset', next: 'Explore on your own',
      stand: [X_END, -0.53, 168], at: [10, 44, 60], hour: 17.62, sound: 'outside',
      lines: [
        'The pyramid today. Its size, every course of it and every room you stood in come from surveys; where something is our guess, the About page says so.',
        'It is all yours now. Climb it, crawl through it, or turn it white again.',
      ],
    },
  ].filter((s) => !s.if || extra[s.if]);
}


/** Runs the scenes. `app`: what main.js can do; `onChange` when what is shown changes. */
export function createVisit(app, list) {
  let at = -1, line = 0, left = 0, time = 0, done = false, busy = false;

  const scene = () => list[at] ?? null;

  function startLine(i) {
    line = i;
    const text = scene().lines[i];
    left = text.split(/\s+/).length / WORDS + PAUSE;
    app.changed();
  }

  async function go(i) {
    if (busy || i < 0) return;
    if (i >= list.length) return stop();
    busy = true;
    const from = scene();
    const s = list[i];
    app.changed();
    try {
      await app.move(s, () => {
        from?.leave?.(app);
        at = i;
        time = 0;
        done = false;
        app.stage(s);
        s.enter?.(app);
      });
    } finally {
      busy = false;
    }
    startLine(0);
  }

  function stop() {
    if (at < 0) return;
    scene()?.leave?.(app);
    at = -1;
    app.ended();
  }

  return {
    get active() { return at >= 0 || busy; },
    get busy() { return busy; },
    get state() {
      const s = scene();
      return s && { id: s.id, title: s.title, line: s.lines[line], next: s.next, n: at, of: list.length, done, ride: !!s.ride };
    },
    start: (i = 0) => go(i),
    next: () => go(at + 1),
    back: () => go(at - 1),
    /** The next line now, for someone who has read this one. */
    skipLine() {
      const s = scene();
      if (s && !busy && line < s.lines.length - 1) { startLine(line + 1); }
    },
    stop,
    tick(dt) {
      const s = scene();
      if (!s || busy) return;
      time += dt;
      s.update?.(time, app);
      if (done || busy) return;
      left -= dt;
      if (left > 0) return;
      if (line < s.lines.length - 1) startLine(line + 1);
      else { done = true; app.changed(); }
    },
  };
}
