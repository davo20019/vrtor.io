// The real heart (real.js) as something to study: held, cut, named, asked about. main.js owns the page, the clock and
// the card; this owns what is done with the heart.
import { Matrix, Quaternion, Ray, TransformNode, Vector3 } from '@babylonjs/core';
import { createReal } from './real.js';
import { createLabels } from './labels.js';
import { CUTS, PLACES, REAL } from './anatomy.js';

/** Where the heart floats: the middle of it, over the stand. */
export const HOME = new Vector3(0, 1.24, 0);
/** How far from its middle a hand can take it or cut it (m). */
const REACH = 0.16;
const QUIZ = 10;
/** How much of a living heart's movement it makes: less, so that a name's dot and the finger on it stay together. */
const SWING = 0.6;
const buzz = (mc, v, ms) => { try { mc?.pulse(v, ms); } catch {} };

/**
 * `page`: what main.js lends: { scene, models, version, render(), inXr(), head(), card, openCard(), fly({ alpha, beta, radius }), onProgress, flatRoom(): half the view's width at the heart }.
 */
export async function createRealMode(page) {
  const { scene, render } = page;
  const stand = new TransformNode('heart-in-hand', scene);
  stand.position.copyFrom(HOME);
  stand.rotationQuaternion = Quaternion.Identity();
  const heart = await createReal(scene, page.models, page.version, page.onProgress);
  heart.root.parent = stand;
  const labels = createLabels(scene);

  const places = PLACES.map((p) => {
    let point = p.mm ? Vector3.FromArray(p.mm).scaleInPlace(0.001) : heart.at(p.at), normal = null;
    if (p.set === 'out') ({ point, normal } = heart.surface(point));
    return { ...p, point, normal, sway: heart.sway(point) };
  });
  const byId = new Map(places.map((p) => [p.id, p]));
  const world = () => heart.local.computeWorldMatrix(true);
  const toWorld = (p) => Vector3.TransformCoordinates(p, world());
  const dirToWorld = (n) => Vector3.TransformNormal(n, world()).normalize();

  // ---------------------------------------------------------------- state
  const small = innerWidth < 700;              // a phone: the names would cover the heart, so only the one asked for
  let shown = true, named = !small, cutId = null, slid = 0, base = null, picked = null, quiz = null, amp = SWING, knife = null, turn = null;

  // ---------------------------------------------------------------- cutting
  function planeOf(c) {
    const q = c.through.map((v) => heart.at(v)), tip = heart.at([478, 185, 108]), top = heart.at([268, 185, 225]);
    const axis = tip.subtract(top).normalize();                 // the left ventricle's, towards its tip
    let n = q.length === 3 ? Vector3.Cross(q[1].subtract(q[0]), q[2].subtract(q[0])).normalize() : axis.clone();
    const want = { front: new Vector3(0, 0.3, 1), left: new Vector3(1, 0.4, 0.5), apex: axis, base: axis.scale(-1) }[c.off];
    if (Vector3.Dot(n, want) < 0) n.scaleInPlace(-1);
    return { point: q[0], normal: n };
  }
  async function apply() {
    const c = base && { point: base.point.add(base.normal.scale(-slid / 1000)), normal: base.normal };
    try { await heart.setCut(c); } catch (err) { console.warn('[hrt] no cut', err); base = null; cutId = null; }
    page.changed?.();
  }
  /** A cut by name (CUTS), or null for the heart whole. */
  async function cutAt(id) {
    cutId = id;
    slid = 0;
    picked = null;
    const c = CUTS.find((x) => x.id === id);
    base = c ? planeOf(c) : null;
    if (quiz) quiz = null;
    if (id && small && !page.inXr()) page.close();
    render();
    await apply();
    // the heart turns to show the cut to whoever is looking, as you would turn it in your hand
    if (holds.length) return;
    if (!base) turn = Quaternion.Identity();
    else {
      const to = page.inXr() ? page.head().subtract(stand.position).normalize() : new Vector3(0, 0.2, 1).normalize();
      const now = Vector3.TransformNormal(base.normal, world().multiply(Matrix.Invert(stand.getWorldMatrix()))).normalize();
      turn = new Quaternion();
      Quaternion.FromUnitVectorsToRef(now, to, turn);
    }
    if (!page.inXr()) page.fly({ alpha: Math.PI / 2, beta: base ? Math.PI / 2 - 0.2 : 1.4, radius: base ? 0.27 : 0.36 });
  }

  // ---------------------------------------------------------------- what can be named now
  function candidates() {
    if (!heart.cut) return places.filter((p) => p.set === 'out').map((p) => ({ ...p, at: p.point }));
    const { point, normal } = heart.cut, list = [];
    for (const p of places) {
      const d = Vector3.Dot(p.point.subtract(point), normal) * 1000;
      if (p.set === 'in' ? Math.abs(d) < p.near : d < -4) list.push({ ...p, at: p.set === 'in' ? p.point.subtract(normal.scale(d / 1000)) : p.point });
    }
    return list;
  }
  const labelled = (list) => list.map((p) => ({
    id: p.id, name: p.name,
    point: () => toWorld(heart.moved(p.at, p.sway)),
    facing: p.set === 'out' ? () => dirToWorld(p.normal) : heart.cut ? () => dirToWorld(heart.cut.normal) : null,
  }));
  let key = '';
  function relabel() {
    const c = heart.cut, k = [named, picked, quiz?.target, quiz?.told, c && [c.point.x, c.point.y, c.point.z, c.normal.x, c.normal.y].map((x) => x.toFixed(4))].join();
    if (k === key) return;
    key = k;
    const all = candidates();
    labels.hot = quiz ? quiz.target : picked;
    if (quiz) labels.set(quiz.told ? labelled(all.filter((p) => p.id === quiz.target)) : []);
    else labels.set(labelled(named ? (c ? all.filter((p) => p.set === 'in' || p.id === picked) : all) : all.filter((p) => p.id === picked)));
  }
  function nearest(p, list = candidates()) {
    let best = null, bd = 0.035;
    for (const q of list) {
      const d = Vector3.Distance(p, q.at);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  // ---------------------------------------------------------------- choosing, and the quiz
  function choose(id) {
    if (quiz) return answer(byId.get(id), id);
    picked = id;
    page.openCard();
  }
  function next() {
    const pool = candidates().filter((p) => (!heart.cut || p.set === 'in') && p.id !== quiz?.target && !quiz?.asked.includes(p.id));
    const p = pool[Math.floor(Math.random() * pool.length)];
    if (!p || quiz.asked.length >= QUIZ) { quiz.done = true; quiz.target = null; quiz.told = null; return page.openCard(); }
    Object.assign(quiz, { target: p.id, told: null, hint: '' });
    quiz.asked.push(p.id);
    page.openCard();
  }
  function ask() {
    picked = null;
    quiz = { asked: [], right: 0, target: null, told: null, hint: '', done: false };
    next();
  }
  function answer(place) {
    if (!quiz?.target || quiz.told || !place) return;
    const right = place.id === quiz.target;
    if (right) quiz.right++;
    quiz.told = right ? 'right' : 'wrong';
    quiz.hint = right ? '' : `You chose: ${place.name}.`;
    page.openCard();
  }
  const hands = [];
  /** Whether a trigger pulled now is the knife's, not the pointer's. */
  const cutting = () => !!knife || hands.some((s) => !holds.some((h) => h.source === s) && near(s));
  /** Something pointed at with a ray (world). Returns whether it was the heart's. */
  function point(ray, mesh) {
    if (mesh?.metadata?.label) { choose(mesh.metadata.label); return true; }
    const p = heart.hit(ray);
    if (!p) return false;
    if (quiz?.target && !quiz.told) {
      // near enough to it counts, whatever else is nearer
      const list = candidates(), t = list.find((q) => q.id === quiz.target);
      answer(t && Vector3.Distance(p, t.at) < 0.012 ? t : nearest(p, list));
      return true;
    }
    const q = nearest(p);
    if (q && !quiz) choose(q.id);
    return true;
  }

  // ---------------------------------------------------------------- the card
  const act = (label, onClick, primary = false) => ({ label, onClick, primary });
  function content() {
    const vr = page.inXr();
    if (quiz?.done) {
      return { kicker: 'Find it', title: `${quiz.right} of ${quiz.asked.length}`, body: quiz.right === quiz.asked.length ? 'All of them. Cut it another way and try again.' : 'Turn the names on and look again at the ones you missed. Each cut has its own questions.', fact: '',
        actions: [act('Done', () => { quiz = null; page.openCard(); }), act('Again', ask, true)] };
    }
    if (quiz) {
      const t = byId.get(quiz.target);
      if (!quiz.told) return { kicker: `Find it · ${quiz.asked.length} of ${QUIZ}`, title: t.name, body: vr ? 'Point at it and pull the trigger.' : 'Click or tap it on the heart. Turn the heart if you need to.', fact: '',
        actions: [act('Stop', () => { quiz = null; page.openCard(); }), act('Show me', () => { quiz.told = 'shown'; page.openCard(); })] };
      return { kicker: quiz.told === 'right' ? 'Right' : quiz.told === 'wrong' ? 'Not quite' : 'Here it is', title: t.name, body: [quiz.hint, t.text].filter(Boolean).join(' '), fact: t.fact,
        actions: [act('Stop', () => { quiz = null; page.openCard(); }), act('Next', next, true)] };
    }
    const p = byId.get(picked);
    if (p) return { kicker: p.set === 'in' ? 'Inside the heart' : 'The heart', title: p.name, body: p.text, fact: p.fact,
      actions: [act('Back', () => { picked = null; page.openCard(); }), act('Close', () => { picked = null; page.close(); }, true)] };
    const c = CUTS.find((x) => x.id === cutId);
    if (c) return { kicker: 'Cut open', title: c.name, body: c.text, fact: vr ? 'Bring a hand close and pull the trigger to cut it your own way. The face of the cut is the scan itself.' : 'Click or tap anything to name it. The slider moves the cut. The face of the cut is the scan itself.',
      actions: [act('Make it whole', () => cutAt(null)), act('Test yourself', ask), act('Look', page.close, true)] };
    return {
      kicker: REAL.kicker, title: REAL.title, body: REAL.body,
      fact: vr ? 'Reach out and squeeze the grip: it is yours, and you feel it beat. Bring the other hand in and pull the trigger to cut. Squeeze both grips to make it bigger. A or X opens this card.'
        : 'Drag to turn it, scroll to come closer, click or tap anything to name it. The buttons below cut it open.',
      source: `${REAL.source} ${REAL.thanks}`,
      actions: [act('Cut it open', () => cutAt('four')), act('Test yourself', ask), ...page.mainActions()],
    };
  }
  /** The headset's strip of tools. */
  function tools() {
    return [
      ...(base ? [act('Whole', () => cutAt(null))] : []),
      ...CUTS.filter((c) => c.id !== cutId).map((c) => act(c.name, () => cutAt(c.id))),
      act(named ? 'Hide the names' : 'Show the names', () => { named = !named; render(); }),
      ...(base ? [act(heart.scan ? 'In colour' : 'As scanned', () => { heart.scan = heart.scan ? 0 : 1; render(); })] : []),
      act('Bring it here', putBack),
    ];
  }

  // ---------------------------------------------------------------- in the hands
  function putBack() {
    turn = null;
    stand.setParent(null);
    stand.position.copyFrom(HOME);
    // within reach of whoever is in the headset, sitting or standing: over the stand if that is, or else before them
    if (page.inXr()) {
      const eye = page.head(), f = page.ahead();
      const there = Math.hypot(eye.x - HOME.x, eye.z - HOME.z) < 0.85 && Math.abs(eye.y - 0.3 - HOME.y) < 0.3;
      if (!there) stand.position.set(eye.x + f.x * 0.5, eye.y - 0.25, eye.z + f.z * 0.5);
      page.onStand(there);
    } else page.onStand(true);
    stand.rotationQuaternion = Quaternion.Identity();
    stand.scaling.setAll(1);
  }
  const pose = (source) => {
    const n = source.grip ?? source.pointer;
    n.computeWorldMatrix(true);
    return { p: n.getAbsolutePosition().clone(), q: n.absoluteRotationQuaternion.clone() };
  };
  /** Whether a hand is close enough to take hold of it, or cut it. */
  const near = (source) => Vector3.Distance(pose(source).p, stand.getAbsolutePosition()) < REACH * Math.max(1, stand.scaling.x * 0.8);
  const holds = [];            // { source, mc, offP, offQ } the first one carries it
  function setUpHands(rig) {
    const aimed = (source) => {
      const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 3);
      source.getWorldPointerRayToRef(ray);
      const c = stand.getAbsolutePosition().subtract(ray.origin), t = Vector3.Dot(c, ray.direction);
      return t > 0 && c.subtract(ray.direction.scale(t)).length() < 0.09 * stand.scaling.x;
    };
    const onCard = (source) => page.card.isCard(rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId));
    const grip = (h) => {
      const { p, q } = pose(h.source), inv = Quaternion.Inverse(q);
      h.offP = new Vector3();
      stand.position.subtract(p).rotateByQuaternionToRef(inv, h.offP);
      h.offQ = inv.multiply(stand.rotationQuaternion);
    };
    const grab = (source, mc) => {
      if (!shown || onCard(source) || holds.some((h) => h.source === source)) return;
      const h = { source, mc };
      if (holds.length === 1) {
        h.span = Math.max(0.05, Vector3.Distance(pose(source).p, pose(holds[0].source).p));
        h.scale = stand.scaling.x;
      } else if (near(source)) grip(h);
      else if (aimed(source)) {
        // reached for from afar: it comes to just in front of the hand
        grip(h);
        h.glide = new Vector3(0, 0.02, 0.1 * stand.scaling.x);
      } else return;
      turn = null;
      holds.push(h);
      buzz(mc, 0.4, 30);
    };
    const drop = (source) => {
      const i = holds.findIndex((h) => h.source === source);
      if (i < 0) return;
      holds.splice(i, 1);
      if (holds.length) { delete holds[0].span; grip(holds[0]); holds[0].glide = null; }
    };
    rig.xr.input.onControllerAddedObservable.add((source) => {
      hands.push(source);
      source.onMotionControllerInitObservable.add((mc) => {
        mc.getComponent('xr-standard-squeeze')?.onButtonStateChangedObservable.add((c) => {
          if (!c.changes.pressed) return;
          if (c.pressed) grab(source, mc);
          else drop(source);
        });
        mc.getComponent('xr-standard-trigger')?.onButtonStateChangedObservable.add((c) => {
          if (!c.changes.pressed || !shown) return;
          if (c.pressed && !holds.some((h) => h.source === source) && near(source) && !onCard(source)) {
            // a knife: the plane the hand's blade is in, what is on the viewer's side goes
            knife = { source, mc, sign: 0 };
            cutId = 'own';
            quiz = null;
            buzz(mc, 0.5, 40);
          } else if (!c.pressed && knife?.source === source) { knife = null; render(); }
        });
      });
    });
    rig.xr.input.onControllerRemovedObservable.add((source) => { hands.splice(hands.indexOf(source), 1); drop(source); if (knife?.source === source) knife = null; });
    scene.onBeforeRenderObservable.add(() => {
      if (!shown || !page.inXr()) return;
      const h = holds[0];
      if (h?.offQ) {
        const { p, q } = pose(h.source);
        if (h.glide) Vector3.LerpToRef(h.offP, h.glide, 0.16, h.offP);
        const o = new Vector3();
        h.offP.rotateByQuaternionToRef(q, o);
        stand.position.copyFrom(p).addInPlace(o);
        stand.rotationQuaternion.copyFrom(q.multiply(h.offQ));
        const two = holds[1];
        if (two) stand.scaling.setAll(Math.max(0.7, Math.min(6, two.scale * (Vector3.Distance(pose(two.source).p, p) / two.span))));
      }
      if (knife) {
        const { p, q } = pose(knife.source), right = new Vector3(), inv = Matrix.Invert(world());
        Vector3.Right().rotateByQuaternionToRef(q, right);
        knife.sign ||= Vector3.Dot(right, page.head().subtract(p)) >= 0 ? 1 : -1;
        base = { point: Vector3.TransformCoordinates(p, inv), normal: Vector3.TransformNormal(right.scale(knife.sign), inv).normalize() };
        slid = 0;
        apply();
      }
    });
  }

  // ---------------------------------------------------------------- every frame
  function update(dt, s) {
    if (!shown) return;
    if (turn) {
      Quaternion.SlerpToRef(stand.rotationQuaternion, turn, Math.min(1, dt / 220), stand.rotationQuaternion);
      if (Math.abs(Quaternion.Dot(stand.rotationQuaternion, turn)) > 0.99999) turn = null;
    }
    amp += ((heart.cut || base ? 0 : SWING) - amp) * Math.min(1, dt / 130);
    heart.beat(1 - (1 - s.weights.vsys) * amp, 0.5 + (s.weights.afill - 0.5) * amp);
    relabel();
    const eye = page.head(), centre = stand.getAbsolutePosition().clone(), ahead = centre.subtract(eye).normalize();
    const right = Vector3.Cross(Vector3.Up(), ahead);
    if (right.lengthSquared() < 1e-5) right.copyFrom(Vector3.Right()); else right.normalize();
    const reach = 0.072 * stand.scaling.x;
    labels.update({ eye, right, up: Vector3.Cross(ahead, right).normalize(), centre, reach, room: page.inXr() ? null : page.flatRoom(centre, right), perSide: small && !page.inXr() ? 4 : 9, ...(small && !page.inXr() ? { angle: 0.017 } : {}) });
  }
  function tick(sound) {
    for (const h of holds) buzz(h.mc, sound === 'lub' ? 0.55 : 0.25, sound === 'lub' ? 70 : 40);
  }

  return {
    heart, stand, labels, places, content, tools, point, cutting, update, tick, setUpHands, cutAt, ask, putBack, candidates, choose,
    /** Slides the cut along itself (mm; more takes more off). */
    slide(mm) { slid = mm; picked = null; return apply(); },
    show(on) {
      shown = on;
      stand.setEnabled(on);
      if (!on) { labels.hide(); quiz = null; knife = null; holds.length = 0; }
    },
    unpick() { if (!picked || quiz) return false; picked = null; render(); return true; },
    get shown() { return shown; },
    get cutId() { return base ? cutId : null; },
    get cut() { return !!base; },
    get named() { return named; },
    set named(v) { named = v; },
    get quiz() { return !!quiz; },
  };
}
