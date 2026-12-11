// One work of art to stand in front of: the shared half of /starry, /cena, /wave, /scream and /david.
// An app gives createExhibit() its text, its views and what is special about it; this does the rest (exhibit.js),
// with the painted surfaces in paint.js, the baked rooms in room.js and the two put together in hang.js.
export { createExhibit } from './exhibit.js';
export { createPainting } from './paint.js';
export { loadRoom } from './room.js';
export { createPlatform, hang, lamp, sheet } from './hang.js';
export { Marble, MirrorOnly } from './plugins.js';
export { frameMeshes, paintMaterial } from './frames.js';
