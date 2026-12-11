// Opening a part up: it comes out in front of you, grown to a size you can look into, everything else goes, and its
// pieces are laid out in rows with their names on them, each about where it lies in the whole. Put together, they go
// back into it where it is.
import { Vector3 } from '@babylonjs/core';

/** How large its largest piece is grown (m). */
const PIECE = 0.34;
/** More pieces than this and it isn't taken further apart; more names than this can't be read. */
const PIECES = 22;
const NAMES = 24;
/** Fewer than this and they're taken apart in their turn. */
const FEW = 7;
/** A name's size: how tall its pill is as the eye sees it (as labels.js draws it, this small), and how wide for its letters. */
const SMALL = 0.6;
const nameTall = (far, small) => 0.052 * small * far;
const nameWide = (text, far, small) => nameTall(far, small) * Math.min(4.5, (text.length * 36 + 80) / 168);
const GAP = 0.02;

export function createOpener({ body, labels, nameOf, noteOf }) {
  let open = null;       // { id, root, pieces }
  const lit = (id) => body.meshesBelow(id).some((m) => m.isEnabled());
  const kidsOf = (id) => body.nodes[id].kids.filter(lit);

  /** What it comes apart into: its own parts, or theirs while there are few. */
  function piecesOf(id) {
    let list = kidsOf(id);
    while (list.length === 1 && kidsOf(list[0]).length) list = kidsOf(list[0]);
    // Level by level, so one side of it doesn't come apart and the other stay whole.
    while (list.length < FEW) {
      const next = list.flatMap((p) => (kidsOf(p).length > 1 ? kidsOf(p) : [p]));
      if (next.length === list.length || next.length > PIECES) break;
      list = next;
    }
    return list;
  }
  /** Whether a part has anything in it to open (and not so much that it's the whole body). */
  const canOpen = (id) => {
    const n = body.meshesBelow(id).length;
    return n > 1 && n <= 260;
  };

  /**
   * Where each piece goes: in rows facing the viewer, the topmost in the top row, each row in order from left to right,
   * so a piece is about where it lies in the whole; bent round the viewer a little. As large as there's room for, in
   * however many rows that takes. { k (times the size it is), at: [{ x, y, z }], across, up }
   */
  function layout(items, far, small, ROOM) {
    let big = 1e-4;
    for (const it of items) big = Math.max(big, it.h.x * 2, it.h.y * 2);
    const most = Math.min(40, PIECE / big);
    const top = items.map((_, i) => i).sort((a, b) => items[b].c.y - items[a].c.y);
    const tall = nameTall(far, small) + GAP;
    let best = null;
    for (let rows = 1; rows <= Math.min(9, items.length); rows++) {
      const list = Array.from({ length: rows }, (_, r) => top.slice(Math.round((r * items.length) / rows), Math.round(((r + 1) * items.length) / rows)).sort((a, b) => items[a].c.x - items[b].c.x));
      const wide = (i, k) => Math.max(items[i].h.x * 2 * k, items[i].name) + GAP * 1.5;
      const high = (row, k) => Math.max(...row.map((i) => items[i].h.y * 2 * k)) + tall;
      const size = (k) => ({ across: Math.max(...list.map((row) => row.reduce((a, i) => a + wide(i, k), 0))), up: list.reduce((a, row) => a + high(row, k), 0) });
      const fits = (k) => {
        const s = size(k);
        return s.across <= ROOM.across && s.up <= ROOM.up;
      };
      let lo = 0, hi = most;
      if (fits(hi)) lo = hi;
      else for (let n = 0; n < 24; n++) fits((lo + hi) / 2) ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
      if (best && lo <= best.k * 1.02) continue;
      const k = Math.max(lo, most * 0.15), at = [], whole = size(k);
      let y = whole.up / 2;
      for (const row of list) {
        const h = high(row, k);
        let x = -row.reduce((a, i) => a + wide(i, k), 0) / 2;
        for (const i of row) {
          const w = wide(i, k), a = (x + w / 2) / far;
          at[i] = { x: far * Math.sin(a), y: y - tall - (h - tall) / 2, z: far * (Math.cos(a) - 1) };
          x += w;
        }
        y -= h;
      }
      best = { k, at, ...whole };
    }
    return best;
  }

  /**
   * Opens node `id` with its middle at `centre`, spread across `right` (a horizontal unit vector, the viewer's right).
   * `far`: how far off the viewer is (m). `small`: the names' size (labels.js). `across`, `up`: the room there is (m). `done()` when its pieces are in place. Returns { across, up }, the room it takes.
   */
  function spread(id, centre, right, { far = 0.95, small = SMALL, across = 1.4, up = 0.95, done = () => {} } = {}) {
    const root = open && within(id, open.root) ? open.root : id;
    if (open) labels.clear('open-');
    // Whole first, whatever has been taken out of it.
    body.snap(id);
    const pieces = piecesOf(id);
    const back = Vector3.Cross(right, Vector3.UpReadOnly);
    const whole = body.boxOf(id);
    const mid = whole.lo.add(whole.hi).scale(0.5);
    const items = pieces.map((p) => {
      const { lo, hi } = body.boxOf(p);
      const c = lo.add(hi).scale(0.5), h = hi.subtract(lo).scale(0.5), off = c.subtract(mid);
      return { p, c, off, local: { x: Vector3.Dot(off, right), y: off.y, z: 0 }, h: { x: Math.abs(right.x) * h.x + Math.abs(right.z) * h.z, y: h.y } };
    });
    const flat = items.map((it) => ({ c: it.local, h: it.h, name: nameWide(nameOf(it.p), far, small) }));
    const l = layout(flat, far, small, { across, up }), k = l.k;
    open = { id, root, pieces, small };
    // The whole goes to its place and size; each piece, measured in the whole as it is now, to where that will carry
    // it to its own. (A piece is moved against its parent, which keeps its place in the whole.)
    let left = 1;
    const one = () => {
      if (--left) return;
      if (open?.id !== id) return;
      name();
      done();
    };
    items.forEach((it, i) => {
      const s = l.at[i];
      const want = right.scale(s.x).add(Vector3.UpReadOnly.scale(s.y)).add(back.scale(s.z)).scale(1 / k);
      left++;
      body.sendTo(it.p, mid.add(want), one);
    });
    // (Last, and by its pieces' middle as they were: a glide measures what it moves when it's sent.)
    body.sendTo(id, centre, one, k);
    one();
    return { across: l.across, up: l.up };
  }
  const within = (id, group) => {
    for (let i = id; i !== null; i = body.parentOf(i)) if (i === group) return true;
    return false;
  };

  /** The names of the biggest pieces, over each wherever it's taken. */
  function name() {
    labels.clear('open-');
    const sized = open.pieces.map((p) => ({ p, ...body.boxOf(p) })).filter((b) => Number.isFinite(b.lo.x));
    sized.sort((a, b) => Vector3.Distance(b.lo, b.hi) - Vector3.Distance(a.lo, a.hi));
    for (const b of sized.slice(0, NAMES)) labels.tag(`open-${b.p}`, body, b.p, { text: nameOf(b.p), sub: noteOf?.(b.p) ?? null, small: open.small });
  }

  return {
    canOpen,
    spread,
    get open() {
      return open;
    },
    /** Its pieces back into it, where it is now. */
    together(done) {
      if (!open) return;
      const { pieces } = open;
      open = null;
      labels.clear('open-');
      let left = pieces.length;
      for (const p of pieces) body.putBack(p, () => --left === 0 && done?.());
    },
    /** Forgets it (its pieces have been put back some other way). */
    forget() {
      open = null;
      labels.clear('open-');
    },
  };
}
