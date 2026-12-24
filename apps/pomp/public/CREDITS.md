# Pompeii before the eruption (/pomp): sources

Built by `assets-src/pomp/prepare_site.py`, `prepare_terrain.py` and `prepare_textures.py`, and in `src/`.
Accessed December 2026.

| What | Source | Licence |
| --- | --- | --- |
| Streets, blocks, house fronts, doors and their addresses (`site/site.json`) | © OpenStreetMap contributors | ODbL 1.0 |
| Forum: colonnades, temple, arches, paving and its slope, measured from the scan | CyArk, Pompeii Forum laser scan | CC BY-NC 4.0 |
| Forum statue bases; House of the Vettii plan | August Mau, *Pompeii: Its Life and Art* (1899), figures | Public domain |
| Election notices (text, place) | *Corpus Inscriptionum Latinarum* IV | Public domain texts; lettering redrawn here |
| Heights in the town (spot heights, Eschebach layer) | Pompeii Bibliotheca et Mappa (PBMP), Eric Poehler et al. | Credited; terms per the project |
| Land outside the town (`site/far*`, `site/near*`) | TINITALY 1.1, INGV (Tarquini et al.) | CC BY 4.0 |
| 79 shoreline, beach ridges, lagoon, Sarno course | Digitised from Aiello et al. 2024 (figures 1b, 8a); Sarno upstream © OpenStreetMap contributors | Facts from the paper; ODbL for the river line |
| `tex/paving`, `forum`, `tufa`, `opus`, `wood`, `stucco_col`, `grass` | Poly Haven (grey_stone_path, large_grey_tiles, medieval_blocks_03, broken_wall, old_planks_02, white_stucco, leafy_grass) | CC0 |
| `tex/sidewalk`, `plaster`, `marble`, `soil`, leaf cards | ambientCG (Ground111, Plaster001, Marble001, Ground023, LeafSet022, LeafSet017) | CC0 |
| `fresco/*` House of the Vettii paintings: photographs straightened to the wall, scaled to the plan, colour-matched; modern fills and losses repainted from the symmetric part of the same wall, lost plaster left showing the wall's own paint | Wikimedia Commons: Diego Delso ("Antigua ciudad de Pompeya, Italia, 2023-03-27, DD 203/204/205/206/208/211/213/214.jpg"), Argo Navis ("House of the Vettii, Pompeii, 20230623 133502 01/10/11/12/26/27/28.jpg"), MentNFG ("Casa dei Vettii WLM24 (15)-(17), (48), (53), (54), (71)-(73), (89)-(91), (93)-(96).jpg"), Yair Haklai ("Ancient Roman frescos in the House of the Vettii (Pompeii)-6.jpg", "-8.jpg"), Chappsnet ("Fresco of the fertility god Priapus, House of the Vettii, Pompeii.jpg"); the cook's room (`x1-*`): "Pompeii - House of the Vetti - 1.jpg" (Jackie and Bob Dunn), "- 2.jpg", "- 3.jpg" (courtesy Johannes Eber), "- 4.jpg" (Klaus Heese) | CC BY-SA 4.0 (`x1-*`: public domain) |
| Graffito CIL IV 4592 (Eutychis), election notice texts and their English | Corpus Inscriptionum Latinarum IV; translations made here | Public domain texts |
| `models/equestrian.glb` | Equestrian statue of Marcus Aurelius (Musei Capitolini), scan by leifchri92 on Sketchfab, via the Objaverse copy | CC BY 4.0 |
| `models/togatus.glb`, `child_goose.glb` | Arringatore (Florence) and Child with Goose (cast, Vienna), scans by Oliver Laric, threedscans.com | No copyright claimed by the author |
| `models/standing2.glb` | Pudicitia, plaster cast KAS199, Statens Museum for Kunst, Copenhagen | Public domain (SMK open data) |

The models were reduced, cleaned and given a plain bronze or marble material here.

Made here, from nothing: the buildings' shapes above what survives, the roofs, the colours of the house fronts,
the shops and their goods, the market stalls, the garden's planting and the tiles texture.

## Sound (`sound/*`)

Recordings from freesound.org (numbers are freesound.org/s/<n>), cut, filtered of modern hum and wind, looped and
mixed here (`assets-src/pomp/prepare_sound.py`).

| Sound | Recordings | Licence |
|---|---|---|
| Fountain | bassimat 863058 (Alleghe); nickmaysoundmusic 460553 | CC0 |
| Air and leaves | kvgarlic 709410; 37735i6 706661 | CC0 |
| Crowd | gecop 640254 (CC0); Metzik 371222, Visby medieval market | CC0; CC BY 4.0 |
| Room tone | composingatnight 697579 | CC0 |
| Carts | lefthandwinnie 403159 (CC BY 4.0); Garuda1982 631829 (CC0); GuntherDorksen 328064 (CC BY 3.0); craigsmith 479734, 438194 (CC0) | as listed |
| Masons | mondofred 321571; Artiom_Constantinov 841053 | CC0 |
| Birds | YleArkisto 350968 (robin), dobroide 391336 (blackbird), MichiJung 870777, 870778 (jackdaw), klankbeeld 626298 (great tit), leonseptavaux 489580 (rock dove): CC BY 4.0. Kimskell 628949 (sparrows), claraluzia 751139 (blackbird): CC0 | as listed |
| Donkeys | felix.blume 705300 (CC0); Garuda1982 539505 (CC BY 4.0) | as listed |
| Dogs | Garuda1982 554600 (CC BY 4.0); IENBA 820267 (CC0) | as listed |
| Steps | Kinoton 546827, ragamuffin 118985, kyles 637555 (CC0); Artninja 742971 (CC BY 4.0) | as listed |
| Doors | dobroide 696191, Garuda1982 652321 (CC BY 4.0); Denis Chapon 191814 (CC0) | as listed |
The Forum's statues stand in for lost ones: none of these models comes from Pompeii.

Trees, grass, ground, stones, floors and weathering shared with other places: `packages/nature/CREDITS.md` (Poly Haven and ambientCG, CC0).
