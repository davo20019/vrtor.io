# Sound Lab (`vrtor.io/snd/`)

A recording studio, in the browser and WebXR, for telling English sounds apart; connected to
Learn English Sounds. Thirty guided contrasts (`src/lessons.js`), which together cover all 44 sounds,
follow the same sequence: compare examples, answer six shuffled listening questions,
look inside a mouth, then record and compare words and sentences. Listening, the mouth and
speaking each have their place in the room. On a page the camera flies between them; in VR the
lesson moves you with a comfort fade.

- **The words** stand on two stone columns (`src/world.js`; the models are from
  `assets-src/snd/words.py`). A word without a model is a record with the word on its label. In VR,
  squeeze to grab a word and let go over the gold ring, or point and tap the word, then the ring.
  The page has buttons too.
- **The head** is BodyParts3D's, cut down the midline. Its tongue, jaw, lips and soft palate morph to the
  poses of all 44 sounds; `src/sounds.js` says which poses, in which order, make each one. Beads follow the air along each sound's path, and the vocal folds glow when the voice is on.
  Tap the tongue, teeth or lips to highlight them. It is an illustration, not a measurement.
- **The sound wall** (`src/wall.js`, `src/sonogram.js`) draws the spectrogram of what you hear. At
  the speaking station it is split: the example in amber above, you in green below, live while you
  record. It is a picture to compare, never a score.
- **The board** of lesson buttons shows only in VR; the page has its card. A/X opens the menu; teleport
  and snap turns use the shared XR shell.

Visitors and spatial voice are optional; starting a recording mutes your visitor microphone and
does not turn it back on automatically. The room's light is baked (`assets-src/snd/room.py`),
so only the head, the words and a few props are lit live.

The library contains the 44 LES guides, including regional entries and the /ju/ sound
pattern. British centering-diphthong guides are labeled and use British examples; the
other lessons use American English. Every guide offers its moving mouth,
a line on how to make the sound, example audio, private recording playback, and a link to its full
LES page. Deep links from LES can open `/snd/?sound=short-i` or
`/snd/?lesson=ship-sheep`. The LES site itself is not modified here.

Examples are bundled MP3s made with synthesized macOS voices (Samantha for American,
Daniel for British). Contrasts with a British sound use Daniel for both words. They are not in the public repository: Apple's licence for those voices
doesn't allow redistributing their output. Without them each item says it has no audio
example and links to its LES guide; on macOS, `node scripts/build-sound-audio.mjs` makes
your own local copies. Recordings remain in memory in the browser tab, stop after eight
seconds, and are discarded on exercise changes, backgrounding, or leaving. Only listening
results and recording counts persist in localStorage. Speaking is self-review, without
automatic pronunciation scores; there is no shared login or cross-site progress sync.

- Build: `npm run build -w @vrtor/snd`; checks: `npm run test:snd`.
- Development: `npm run dev` includes Sound Lab at `/snd/`.
- Deployment: deploy `vrtor-snd` before the home Worker; the root deploy script does this.
- Refresh LES data: `node scripts/import-sound-guides.mjs /path/to/learnenglishsounds`.
- Rebuild the models: [assets-src/snd/README.md](../../assets-src/snd/README.md).
- Rebuild audio on macOS with `say` and `ffmpeg`: `node scripts/build-sound-audio.mjs`.

The catalog, `/sounds`, `/sound-lab`, `/english`, sitemap, and headset room menu all
include Sound Lab. Desktop/mobile browser flows, bundled audio, recording lifecycle,
local routing and caching have been checked. Grip/drop acceptance, input fallback, and controller/session cleanup have automated checks.
Physical headset comfort, reach, controller behavior, menu placement,
and microphone permission behavior still require a headset check.
