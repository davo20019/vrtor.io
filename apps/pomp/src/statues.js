// The stand-in statues (public/models; sources and licences in public/models/CREDITS.md). Every one is a scan of a
// real Roman statue, none of them from Pompeii's Forum: its own statues were taken away or melted down after 79.
// Each file is one mesh, Y up, its base at the origin, its front toward +Z; `metal` picks the material.
export const STATUES = {
  equestrian: { file: 'equestrian.glb', metal: 'bronze' },
  togatus: { file: 'togatus.glb', metal: 'bronze' },
  standing: { file: 'standing2.glb', metal: 'marble' },
  goose: { file: 'child_goose.glb', metal: 'marble', scale: 0.62 },
};
