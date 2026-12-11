// Distances and times: how far a thing is now, when its light set out, and what was happening here then.
let table = null;
export function setTable(t) {
  table = t;
}

/** Years ago that light now arriving from something `ly` away (its distance today) set out. */
export function lookback(ly) {
  const g = ly / 1e9;
  if (g < 0.02) return ly;
  return lookup(table.gly, table.gyr, g) * 1e9;
}
/** The other way: how far away now is what light that left `years` ago came from. */
export function reach(years) {
  if (years < 2e7) return years;
  return lookup(table.gyr, table.gly, years / 1e9) * 1e9;
}
function lookup(xs, ys, x) {
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let a = 0, b = xs.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (xs[m] > x) b = m;
    else a = m;
  }
  return ys[a] + ((ys[b] - ys[a]) * (x - xs[a])) / (xs[b] - xs[a]);
}

const trim = (x, n) => {
  const s = x.toPrecision(n);
  return Number(s).toLocaleString('en-US', { maximumFractionDigits: 2 });
};
/** "2.5 million", "640", "45 billion". */
export function count(x, n = 2) {
  if (x >= 9.95e8) return `${trim(x / 1e9, x >= 1e10 ? Math.max(n, 3) : n)} billion`;
  if (x >= 9.95e5) return `${trim(x / 1e6, n)} million`;
  if (x >= 1000) return trim(x, n);
  return trim(x, x < 10 ? 2 : 3);
}
export const lightYears = (ly, n) => `${count(ly, n)} light years`;
export const yearsAgo = (y) => `${count(y, 3)} years ago`;

const NOW = new Date().getFullYear();
/** By calendar year, for light that left within history. */
const DATED = [
  [1990, 'the year the Hubble telescope was launched'], [1969, 'the year people first walked on the Moon'], [1945, 'the year the Second World War ended'],
  [1912, 'the year the Titanic sailed'], [1889, 'the year the Eiffel Tower opened'], [1825, 'when the first railways opened'], [1776, 'the year America declared independence'],
  [1687, 'the year Newton explained gravity'], [1609, 'the year Galileo turned a telescope on the sky'], [1503, 'when Leonardo was painting the Mona Lisa'],
  [1347, 'the year the Black Death reached Europe'], [1250, 'when the Mongols ruled Asia'], [1066, 'the year of the Battle of Hastings'], [800, 'the year Charlemagne was crowned'],
  [476, 'the year Rome fell'], [79, 'the year Vesuvius buried Pompeii'], [-30, 'when Cleopatra died'], [-440, 'when the Parthenon was being built'],
  [-1330, 'in the time of Tutankhamun'], [-2560, 'when the Great Pyramid was being built'],
];
/** By years ago. */
const AGO = [
  [5200, 'when people were first writing things down'], [7500, 'when the wheel had not been invented'], [11000, 'when the first farmers were planting crops'], [20000, 'in the depths of the last ice age'],
  [40000, 'when people were first painting caves'], [75000, 'when mammoths walked and most people still lived in Africa'], [160000, 'when our kind was new'],
  [300000, 'when the first of our kind were born'], [800000, 'when our ancestors were learning to use fire'], [2.5e6, 'when our ancestors were chipping their first stone tools'],
  [3.3e6, 'in the time of Lucy, who walked upright'], [6.5e6, 'when our line and the chimpanzees were parting'], [1.2e7, 'when apes lived across Europe'], [2.2e7, 'when grass was spreading over the plains'],
  [3.4e7, 'when Antarctica was freezing over'], [4.9e7, 'when whales still had legs'], [6.6e7, 'when the dinosaurs died'], [1e8, 'when flowers were still new'],
  [1.5e8, 'in the time of Stegosaurus'], [2e8, 'when all the land was breaking up into continents'], [2.52e8, 'when nearly everything alive died out'],
  [3.1e8, 'when dragonflies were as big as crows'], [3.75e8, 'when fish were first crawling ashore'], [4.7e8, 'when the first plants were reaching land'],
  [5.3e8, 'when animals were first growing eyes'], [6.8e8, 'when the whole Earth was a ball of ice'], [1e9, 'when almost all life was still single cells'],
  [1.7e9, 'when cells like ours were new'], [2.4e9, 'when the air was first filling with oxygen'], [3.5e9, 'when the oldest life we know of was alive'],
  [4.2e9, 'when the Earth was young and its seas were new'], [4.57e9, 'as the Sun was being born'], [6e9, 'before there was a Sun or an Earth'],
  [8e9, 'when the Milky Way was half its age'], [1e10, 'when stars were being born faster than ever since'], [1.2e10, 'when the Milky Way was young'],
  [1.31e10, 'when the first galaxies were lighting up'], [1.36e10, 'when the first stars were lighting up'], [1.378e10, 'when the universe first turned clear'],
];
/** What was happening here that many years ago. */
export function then(years) {
  if (years < 5000) {
    const y = NOW - years;
    if (years < 2) return 'about now';
    const year = Math.round(y);
    let best = null;
    for (const [at, text] of DATED) if (Math.abs(at - y) <= Math.max(1.2, years * 0.06) && (!best || Math.abs(at - y) < Math.abs(best[0] - y))) best = [at, text];
    const named = year > 0 ? `in ${year}` : `in ${1 - year} BC`;
    if (!best) return named;
    return Math.abs(best[0] - y) <= 1.2 ? best[1] : `about ${best[1]}`.replace(/about (when|in) /, '$1 ').replace('about the year', 'around the year');
  }
  let best = AGO[0];
  for (const e of AGO) if (Math.abs(Math.log(e[0] / years)) < Math.abs(Math.log(best[0] / years))) best = e;
  if (years > 4.7e9 && best[0] < 4.7e9) return 'before there was a Sun or an Earth';
  return best[1];
}
/** "Its light left 66 million years ago, when the dinosaurs died." (no full stop) */
export const left = (ly) => {
  const y = lookback(ly);
  return y < 5000 ? `${count(y, 3)} years ago, ${then(y)}` : `${yearsAgo(y)}, ${then(y)}`;
};
