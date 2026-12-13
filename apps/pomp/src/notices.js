// Election notices (programmata) painted on the house fronts, each one real, at the doorway it was recorded at
// (CIL IV, as quoted by Pompeii in Pictures from EDCS/EDR, Della Corte 1965, Varone and Stefani 2009). Red paint
// mostly, some black, on a whitewashed patch above the socle; the candidates of the March 79 election freshest.
// Where a doorway isn't on OpenStreetMap, `near` gives the front it is on, counted along the street from its neighbours.
import { DynamicTexture } from '@babylonjs/core';

export const NOTICES = [
  // Via di Mercurio, east side (insula VI.10)
  { addr: 'VI.10.7', name: "Casa dell'Ancora", cil: 26, text: 'N·BARCHAM·IIVIR·V·B·O·V·F', small: 'ITA·VOBIS·VENVS·POMPEIANA·SACRA·SANCTA·PROPITIA·SIT', en: 'Elect N. Barca duovir, a good man; so may holy Venus of Pompeii be kind to you.' },
  { addr: 'VI.10.7', name: "Casa dell'Ancora", cil: 161, text: 'M·HOLCONIVM·PRISCVM', small: 'AED·O·V·F', en: 'Elect M. Holconius Priscus aedile.' },
  { addr: 'VI.10.7', name: "Casa dell'Ancora", cil: 158, text: 'SABINVM·AED', small: 'MELISSAEVS·ET·TINTIRIVS·OPTIMVM·IVVENVM·ROG', en: 'Melissaeus and Tintirius ask for Sabinus as aedile, best of young men.', old: true },
  { addr: 'VI.10.4', near: [-73.5, 211.5], cil: 171, text: 'A·VETTIVM·FIRMVM·AED', small: 'O·V·F·DIGN·EST·CAPRASIA·CVM·NYMPHIO·ROG·VNA·ET·VICINI', en: 'Elect A. Vettius Firmus aedile, he is worthy. Caprasia with Nymphius asks it, and the neighbours too.', old: true },
  { addr: 'VI.10.4', near: [-73.5, 211.5], cil: 27, text: 'M·POMPON·AED', small: 'V·B', en: 'M. Pomponius for aedile, a good man.', old: true },
  { addr: 'VI.10.1', cil: 242, text: 'MODESTVM', small: '', en: 'Modestus (for aedile).', y79: true },
  // Via di Mercurio, west side (insula VI.8)
  { addr: 'VI.8.20', cil: 198, text: 'C·GAVIVM·RVFVM·IIVIR·I·D', small: 'O·V·F', black: true, y79: true, en: 'Elect C. Gavius Rufus duovir with judicial power.' },
  { addr: 'VI.8.20', cil: 193, text: 'HYPSAEVM·QVINQ', small: 'D·R·P·VICINI·VOLVNT', en: 'The neighbours want Hypsaeus as quinquennial duovir, worthy of public office.', old: true },
  { addr: 'VI.8.20', cil: 201, text: 'CELSVM·AED', small: 'O·V·F', en: 'Elect Celsus aedile.', old: true },
  { addr: 'VI.8.22', near: [-76.8, 196.5], cil: 202, text: 'M·HOLCONIVM·PRISCVM·IIVIR·I·D', small: 'POMARI·VNIVERSI·CVM·HELVIO·VESTALE·ROG', y79: true, en: 'All the fruit sellers, with Helvius Vestalis, ask for M. Holconius Priscus as duovir.' },
  { addr: 'VI.8.22', near: [-76.8, 196.5], cil: 210, text: 'SAMELLIVM·AED', small: 'O·V·F', y79: true, en: 'Elect Samellius aedile.' },
  { addr: 'VI.8.22', near: [-76.8, 196.5], cil: 204, text: 'A·VETTIVM·CAPRASIVM·FELICEM·AED', small: 'O·V·F·VICINI', en: 'The neighbours: elect A. Vettius Caprasius Felix aedile.', old: true },
  { addr: 'VI.8.23', near: [-79.5, 202.5], cil: 212, text: 'M·SAMELLIVM·AED', small: 'O·V·F', y79: true, en: 'Elect M. Samellius aedile.', after: true },
  { addr: 'VI.8.23', near: [-79.5, 202.5], cil: 213, text: 'MODESTVM·AED', small: 'D·R·P·O·V·F', y79: true, en: 'Elect Modestus aedile, worthy of public office.', after: true },
  // Via di Mercurio, insulae VI.7 and VI.9
  { addr: 'VI.7.18', near: [-107.5, 260], cil: 217, text: 'SAMELLIVM·AED', small: 'FABIVS·ROG', y79: true, en: 'Fabius asks for Samellius as aedile.' },
  { addr: 'VI.7.18', near: [-107.5, 260], cil: 224, text: 'CERRINIVM·AED', small: 'TYRANNVS·ROG', en: 'Tyrannus asks for Cerrinius as aedile.', old: true },
  { addr: 'VI.7.20', near: [-111, 268], cil: 222, text: 'Q·MARIVM·RVFVM·M·EPIDIVM·SABINVM·AEDILES', small: 'O·V·F·DIGNI·SVNT·DEALBATORE·ONESIMO', en: 'Elect Q. Marius Rufus and M. Epidius Sabinus aediles; they are worthy. Whitewashed by Onesimus.', old: true },
  { addr: 'VI.9.2', cil: 179, text: 'CASELLIVM', small: 'ERASTVS·CVPIT·AED', en: 'Erastus wants Casellius as aedile.', old: true },
  { addr: 'VI.9.2', cil: 178, text: 'MARCELLVM·AED', small: 'D·R·P', en: 'Marcellus for aedile, worthy of public office.', old: true },
  { addr: 'VI.9.3', near: [-112.3, 290], cil: 177, text: 'M·CERRINIVM·VATIAM·AED', small: 'O·V·F', en: 'Elect M. Cerrinius Vatia aedile.', old: true, after: true },
  // Vicolo dei Vettii, west side (insula VI.15): on the Vettii's own front, and the doors north of it.
  { at: 'vettii', o: -6.5, cil: 3509, text: 'VETTI·CONVIVA·AVGVSTALIS', small: '', en: 'Vettius Conviva, Augustalis (one of the house\'s two owners), backs a candidate.' },
  { at: 'vettii', o: -3.6, cil: 3522, text: 'SABINVM·AED', small: 'A·VETTIVS·RESTITVTVS·ROG', y79: true, en: 'Restitutus (the other owner) asks for Sabinus as aedile.' },
  { at: 'vettii', o: 8.5, cil: 3527, text: 'PVPIVM·IIVIR·I·D', small: 'O·V·F·APPVLEIA·CVM·MVSTIO·VICINO·F·ET·NARCISSVS·VOS·ROGAT', en: 'Appuleia with her neighbour Mustius, and Narcissus, ask you to elect Pupius duovir.', old: true },
  { at: 'vettii', o: 13, cil: 3529, text: 'M·PVPIVM·RVFVM·IIVIR·I·D', small: 'DIGNVM·R·P·O·F·MVSTIVS·FVLLO·FACIT·ET·DEALBAT·SCR·VNICVS·SINE·RELIQ·SODALIB', en: 'Mustius the fuller does this and whitewashes it; he wrote it alone, without the rest of his mates.', old: true },
  { at: 'vettii', o: 17, cil: 3528, text: 'A·VESONIVM·IIVIR', small: 'O·V·F·OVIA', en: 'Ovia asks you to elect A. Vesonius duovir.', old: true },
  // Vicolo dei Vettii, east side, and the crossroads notices of Crocus the salt-seller.
  { at: 'crossing', o: 1.5, text: 'M·HOLCONIVM·IIV·I·D', small: 'O·V·F·SALARIVS', y79: true, en: 'The salt-seller asks you to elect M. Holconius duovir.' },
  { at: 'crossing', o: 4.5, text: 'SAMELLIVM·AED', small: 'CROCVS·C·S·F', y79: true, en: 'Crocus asks for Samellius as aedile.' },
  { at: 'crossing', o: 7.5, text: 'MODESTVM·AED', small: 'SALARIVS·ROG', y79: true, en: 'The salt-seller asks for Modestus as aedile.' },
  { at: 'east', o: 14, cil: 6672, text: 'CASELLIVM·AED', small: 'VINDEMITORES·ROG', en: 'The grape-pickers ask for Casellius as aedile.', old: true },
];

/** Paint every notice into one texture; each gets { u0, v0, u1, v1, aspect }. */
export function paintNotices(scene) {
  const W = 2048, H = 2048, row = 96, tex = new DynamicTexture('notices', { width: W, height: H }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, W, H);
  let x = 0, y = 0;
  for (const n of NOTICES) {
    ctx.save();
    const big = 52, small = 24;
    ctx.font = `700 ${big}px Georgia, "Noto Serif", "Times New Roman", serif`;
    // Rustic capitals: tall and narrow, so the same words are squeezed across.
    const squeeze = 0.62;
    const w1 = ctx.measureText(n.text).width * squeeze;
    ctx.font = `700 ${small}px Georgia, "Noto Serif", serif`;
    const w2 = ctx.measureText(n.small).width * 0.7;
    const w = Math.min(W - 8, Math.max(w1, w2) + 40);
    if (x + w > W) { x = 0; y += row; }
    // The whitewashed patch, its edge brushed and uneven.
    const fresh = n.y79 ? 1 : n.old ? 0.82 : 0.92;
    ctx.fillStyle = `rgba(250,247,238,${fresh})`;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 6);
    for (let k = 0; k <= 10; k++) ctx.lineTo(x + 4 + (w - 8) * k / 10, y + 4 + Math.sin(k * 2.3 + y) * 2);
    for (let k = 10; k >= 0; k--) ctx.lineTo(x + 4 + (w - 8) * k / 10, y + row - 6 + Math.sin(k * 1.7 + x) * 2);
    ctx.closePath(); ctx.fill();
    const ink = n.black ? `rgba(28,24,22,${n.old ? 0.75 : 0.95})` : `rgba(158,32,20,${n.old ? 0.7 : 0.95})`;
    ctx.fillStyle = ink;
    ctx.translate(x + w / 2, y + 12);
    ctx.save(); ctx.scale(Math.min(squeeze, (w - 30) / Math.max(1, w1 / squeeze)), 1);
    ctx.font = `700 ${big}px Georgia, "Noto Serif", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(n.text, 0, 0); ctx.restore();
    if (n.small) {
      ctx.save(); ctx.scale(Math.min(0.7, (w - 30) / Math.max(1, w2 / 0.7)), 1);
      ctx.font = `700 ${small}px Georgia, "Noto Serif", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(n.small, 0, big + 6); ctx.restore();
    }
    ctx.restore();
    n.uv = { u0: x / W, u1: (x + w) / W, v0: 1 - (y + row) / H, v1: 1 - y / H };
    n.size = [w / row * 0.42, 0.42];
    x += w;
  }
  tex.update(true);
  tex.hasAlpha = true;
  return tex;
}
