// What is drawn more cheaply in a headset. Whatever has a cheaper way to be drawn asks to be told.
const told = [];
export const headset = {
  on: false,
  /** Calls `fn(on)` now, and each time you go into the headset or come out. */
  tell(fn) {
    told.push(fn);
    fn(this.on);
  },
  set(on) {
    if (on === this.on) return;
    this.on = on;
    for (const fn of told) fn(on);
  },
};

/** What is drawn when, front to back: what hides the rest first, the sky last. Less is sooner. */
export const ORDER = { bones: 1, body: 3, ground: 10, far: 11, water: 12, plants: 20, sky: 1e6 };
