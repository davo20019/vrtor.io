// The model's pictures (extract.py) -> KTX2 for the headset: each set's colour, bumps and surface, and one sheet of
// small copies for far off.   node textures.mjs <out folder> <app's public/station folder>
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const [out, dest] = process.argv.slice(2);
const sets = JSON.parse(fs.readFileSync(`${out}/soup.json`)).sets;
const tmp = `${out}/small`;
fs.mkdirSync(tmp, { recursive: true });
fs.mkdirSync(dest, { recursive: true });
const png = (name) => `${out}/tex/${name.replace(/\//g, '_')}.png`;
const basis = (file, to, flags) => execFileSync('basisu', ['-ktx2', '-etc1s', '-mipmap', '-comp_level', '2', ...flags, file, '-output_file', `${dest}/${to}.ktx2`], { stdio: 'ignore' });

/** Colours spread into the see-through parts, so nothing dark bleeds in at their edges. */
async function colour(name, size) {
  const { data, info } = await sharp(png(name)).ensureAlpha().resize(size, size, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const solid = Buffer.from(data);
  for (let i = 3; i < solid.length; i += 4) if (data[i] < 128) { solid[i] = 0; }
  const blur = await sharp(solid, { raw: info }).blur(12).raw().toBuffer();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 128) {
    for (let c = 0; c < 3; c++) data[i + c] = blur[i + c];
  }
  return { data, info };
}
const T = 512, N = 8;
const layers = [], flat = [];
for (const [i, s] of sets.entries()) {
  if (s.diffuse) {
    const src = await sharp(png(s.diffuse)).metadata();
    const size = Math.min(1024, src.width);
    const { data, info } = await colour(s.diffuse, size);
    const img = s.cut ? sharp(data, { raw: info }) : sharp(data, { raw: info }).removeAlpha();
    await img.png().toFile(`${tmp}/${i}-c.png`);
    basis(`${tmp}/${i}-c.png`, `c${i}`, ['-q', '225']);
    const small = await sharp(data, { raw: info }).resize(T, T).png().toBuffer();
    layers.push({ input: small, left: (i % N) * T, top: Math.floor(i / N) * T });
    let w = 0; const a = [0, 0, 0];
    for (let k = 0; k < data.length; k += 4) if (data[k + 3] > 128) { w++; for (let c = 0; c < 3; c++) a[c] += data[k + c]; }
    flat[i] = a.map((x) => Math.round(x / w));
  } else flat[i] = [232, 232, 228];
  if (s.normal && fs.existsSync(png(s.normal))) {
    const size = Math.min(1024, (await sharp(png(s.normal)).metadata()).width);
    await sharp(png(s.normal)).removeAlpha().resize(size, size).png().toFile(`${tmp}/${i}-n.png`);
    basis(`${tmp}/${i}-n.png`, `n${i}`, ['-linear', '-q', '235', '-normal_map']);
  }
  if (s.orm && fs.existsSync(png(s.orm))) {
    await sharp(png(s.orm)).removeAlpha().resize(512, 512).png().toFile(`${tmp}/${i}-s.png`);
    basis(`${tmp}/${i}-s.png`, `s${i}`, ['-linear', '-q', '160']);
  }
  console.log(i, s.name, flat[i].join(','));
}
for (const [i, c] of flat.entries()) {
  const q = T / N;
  layers.push({ input: { create: { width: q, height: q, channels: 4, background: { r: c[0], g: c[1], b: c[2], alpha: 1 } } }, left: 7 * T + (i % N) * q, top: 7 * T + Math.floor(i / N) * q });
}
await sharp({ create: { width: T * N, height: T * N, channels: 4, background: { r: 150, g: 150, b: 150, alpha: 1 } } }).composite(layers).png().toFile(`${tmp}/sheet.png`);
basis(`${tmp}/sheet.png`, 'sheet', ['-q', '200']);
// what each set's surface is like on average: how metallic, how rough
const surf = [];
for (const [i, s] of sets.entries()) {
  if (!s.orm || !fs.existsSync(png(s.orm))) { surf.push([s.diffuse ? 0.6 : 0.55, 0]); continue; }
  const st = await sharp(png(s.orm)).removeAlpha().stats();
  surf.push([+(st.channels[1].mean / 255).toFixed(2), +(st.channels[2].mean / 255).toFixed(2)]);
}
fs.writeFileSync(`${dest}/surfaces.json`, JSON.stringify(sets.map((s, i) => ({ c: !!s.diffuse, n: fs.existsSync(`${dest}/n${i}.ktx2`), s: fs.existsSync(`${dest}/s${i}.ktx2`), cut: s.cut, flat: flat[i], surf: surf[i] }))));
