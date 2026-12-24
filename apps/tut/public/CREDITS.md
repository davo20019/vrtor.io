# Tutankhamun's tomb (vrtor.io/tut): credits and sources

Everything you see and hear here was made for VRtor: the tomb in code (`apps/tut/src`), the surfaces drawn from
noise (`assets-src/tut/textures.py`), the sounds synthesized in the browser, and the objects of the Antechamber
(`models/*.glb`) built in Blender as measured replicas: their sizes from Carter's object cards, their places from the
1:10 plan, their shapes and poses fitted to Harry Burton's photographs of 1922-23 (public domain) through cameras
solved from the room's known sizes (`assets-src/tut/couches`, `statues`, `chariots`, `objects_west`, `objects_east`).
Their patterns and painted scenes are drawn for VRtor; no photograph is shipped. Dust and wear are computed in the
browser from each object's shape (`src/dust.js`). The KTX2 decoders in `ktx2/` are Apache 2.0
(licence files alongside); the Draco decoders in `draco/` are Google's, Apache 2.0 (github.com/google/draco).

## Used under licence

- The bodies of the two guardian statues are shaped from the skin of **BodyParts3D**, © The Database Center for
  Life Science, licensed under CC Attribution 4.0 International
  (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html), posed, slimmed to the statues' measured
  widths and coated as resin and gold.

## Words quoted

Howard Carter and A. C. Mace, *The Tomb of Tut.ankh.Amen*, vol. I (London, 1923). Public domain.
Carter's journal for 26 November 1922 (Griffith Institute, Oxford, TAA i.2.1) is mentioned for its different wording
("Yes, it is wonderful"), not reproduced.

## Facts the model rests on (consulted, not copied)

- The tomb's sizes, slopes, levels and doorways: Theban Mapping Project, KV 62 (thebanmappingproject.com).
- Where each object stands in the Antechamber: the 1:10 plan of the room by Lindsley Hall and Walter Hauser,
  Griffith Institute, Carter MSS i.G.11, checked against Harry Burton's photographs of the room (1922-23).
- Object sizes: Howard Carter's object cards and the Griffith Institute's object records.
- The seals and the reclosings of the doorways: Carter and Mace, vol. I, and the Griffith Institute's seal notes.
- The rock and the plaster: A. Lucas's notes on materials in Carter's volumes.

## What is simplified or inferred

- Each object's size, place and outline are measured; what no photograph shows (backs, undersides, some
  profiles, the decoration of a few small pieces) is inferred. The painted chest's scenes are drawn from the descriptions of them, not copied, and are simplified.
- The statues' faces are modelled from the photographs at the size of a handspan; they are not portraits.
- The small finds Carter numbered under the couches (sistra, a uraeus, a basket, and a few others) are left out.
- The seal impressions are drawn from the descriptions of the seal types, not copied from photographs.
- The height of the Burial Chamber doorway, the design of the wooden grille, the bouquets' lengths and the places
  of Callender's lamps on 27 November are not recorded and are estimated.
- The Valley round the steps is a simple stand-in, not a survey.
- Nobody was photographed on 26 November 1922. The people present are here only as their recorded words.

Trees, grass, ground, stones, floors and weathering shared with other places: `packages/nature/CREDITS.md` (Poly Haven and ambientCG, CC0).
