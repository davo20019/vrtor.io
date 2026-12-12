// Sizes and colours of the plants at Los Túneles. Sources and how much they agree: assets-src/galapagos/plants.md.
// Metres; colours 0xRRGGBB (sRGB, sampled from CC photographs taken at Los Túneles and Puerto Villamil).
export const P = {
  // Candelabra cactus, Jasminocereus thouarsii var. sclerocarpus (the Isabela form): stems 3 to 6 m (Schumann 1902;
  // the columns at Cabo Rosa look mostly 2 to 4 m), trunk 15 to 22 cm; few branches, mostly parallel, leaving the
  // trunk near the ground or up to about 1 m and turning straight up within a joint (photos). Joints 10 to 50 cm long,
  // about 3 to 4 times as long as thick; about 15 ribs 1 cm high; areoles 6 to 10 mm apart.
  candelabra: {
    height: [2.2, 5], trunk: 0.18, arm: 0.12, arms: [0, 4], branchAt: [0.2, 1.1], spread: [0.15, 0.35], elbow: 0.2,
    rebranch: 0.15, sides: 7, segment: 0.4, pinch: 0.72, ring: 0.1,
    // Its fruit, 72 x 46 mm and red-magenta, on the upper joints (iNat 226854351, measured against a watch).
    fruit: [0.072, 0.046], fruiting: 0.4,
  },
  // Prickly pear at Cabo Rosa: Stewart's "Cape Rose" Opuntia, Howell's O. saxicola (now O. galapageia var.
  // saxicola): 1 to 3 m, a short trunk sheathed in spines for life, a rounded crown; pads 25 to 30 by 20 to 25 cm,
  // about 2 cm thick (a stand-in from another variety); areoles about 2 cm apart. Trunk thickness not published: 0.2 m.
  opuntia: { trunkHeight: [0.2, 0.7], trunk: 0.2, pad: [0.28, 0.22, 0.022], crown: 4, depth: 3 },
  // Red mangrove, Rhizophora mangle, in "small swamps" at Cabo Rosa (Stewart 1911): low domes about 2.4 times as wide
  // as their height over the water, prop roots in the lower quarter of that height, each about 1.1 m long, the
  // outermost arching a little past the crown (Méndez-Alonzo et al. 2015; the Villamil photo). Root thickness is not
  // published: 4 cm.
  mangrove: {
    height: [1.6, 3], skirt: 0.4, stem: 0.08, root: 0.04, rootFrom: [0.3, 0.8], rootReach: [0.5, 1.1], rootSpacing: 0.45,
    top: 0.35, bank: 1.2, floor: 3.5,
    // Patches of mangrove from Esri World Imagery (layout.window's classes, patches over 10 m² within 120 m of the
    // start): centre, width east-west and depth north-south. The seahorse holds on at the south side of the nearest.
    islets: [
      { x: 15.2, z: 36.1, w: 8.4, d: 6.0, seahorse: -Math.PI / 2 },
      { x: -50.7, z: 31.6, w: 19.1, d: 15.5 },
      { x: 85.6, z: -14.3, w: 10.7, d: 8.4 },
      { x: 96.1, z: -7.0, w: 6.0, d: 6.0 },
      { x: 110.9, z: -8.4, w: 4.8, d: 6.0 },
      { x: -75.4, z: 23.5, w: 4.8, d: 9.6 },
      { x: -87.8, z: 37.2, w: 6.0, d: 3.6 },
    ],
  },
  shader: {
    STEM_RIBS: 15, AREOLE: 0.008, SEGMENT: 0.4,
    STEM_CREST: 0x899a6e, STEM_GROOVE: 0x56694f, STEM_OLD: 0x7e8078, SPINE: 0xc9c9ab, FRUIT: 0xee5f6d,
    PAD_AREOLES: 50, PAD: 0x768a5f, PAD_SPINE: 0xb8a062,
    BARK: 0x6b655f, BARK_DARK: 0x534b4a,
    ROOT: 0x3c3232, ROOT_WET: 0x5e5a3a,
    LEAF: 0x5c7230, LEAF_YOUNG: 0x93ab2e,
  },
};
