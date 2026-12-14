# Sources: people and animals

## Inputs to the build

`build.sh` reads these, downloaded into `$PEOPLE_SRC/rb/<name>/` (default `~/projects/vrtor-notes/people/src/rb`, outside
the repository), each folder holding the avatar's `Export/<name>.fbx` and `Textures/*_color*.tga` as they are in the
Microsoft Rocketbox repository (github.com/microsoft/Microsoft-Rocketbox, `Assets/Avatars/...` and
`Assets/Animals/...`, MIT):

- Heads (faces kept): Male_Adult_02, Male_Adult_03, Male_Adult_05, Male_Adult_07, Male_Adult_13, Male_Adult_19 (Jesus,
  its keffiyeh removed), Male_Adult_20, Gardener_Male_01, Sports_Male_01, Female_Adult_05, Female_Adult_10,
  Female_Adult_11, Female_Adult_14,
  Male_Child_01, Female_Child_01.
- Bodies under the clothes: Sports_Male_01 (men), Sports_Female_01 (women), Male_Child_02 (children).
- Animals: Donkey_Grey_01, Sheep_White_01.

Everything else (clothes, sandals, tassels, props, linen, textures) is made by the scripts here.

## What the sizes and colours rest on

Published sources; where a number is a modelling estimate it says so.

| Item | Used here | Evidence |
|---|---|---|
| Stature | men 1.60 to 1.71 m (mean about 1.66), women 1.49 to 1.54 m, children 1.22 and 1.27 m | Nagar, "Human skeletal remains of Jews from the Hellenistic and Roman periods", IAA database summary (2011): means 166 cm men, 147 cm women; repeated by J. E. Taylor, *What Did Jesus Look Like?* (2018). Women's figure set a little above the mean. |
| Tunic | two rectangles sewn at shoulders and sides, neck slit, no set-in sleeves, belted, hem just below the knee (men) or at the ankle (women); natural wool, cream to light brown, some linen | Cave of Letters and Murabba'at tunics (Yadin 1963; Crowfoot 1961), via L. Roussin in Sebesta and Bonfante (eds), *The World of Roman Costume* (1994), A. Croom, *Roman Clothing and Fashion*, and Taylor (2018); Khirbet Qazone tunic 117 x 142 cm (Granger-Taylor 2000); fibre counts in O. Shamir and N. Sukenik (2010). |
| Clavi | two stripes shoulder to hem front and back, 2.5 cm (1.8 cm on children), in brown, madder red or imitation purple | Murabba'at clavi colours (Sukenik et al. 2013); stripe widths 1 to 4 cm at Mons Claudianus (Mannering 2000, via Croom). Width and spacing on Judean tunics not found: estimate. |
| Mantle | 2.6 x 1.05 m (men, real size, wrapped over the left shoulder and under the right arm), 2.5 x 1.25 m (women, over the head), gamma-shaped corner marks | Cave of Letters mantle 270 x 140 cm (Granger-Taylor 2000; Taylor 2018); gammadia (Yadin 1963). The men's mantle is narrower than the finds so that it hangs to the knee; see "Uncertain". |
| Tassels (tzitzit) | a bundle of white wool cords 7.5 cm long at each of the four corners | Numbers 15:38, Deuteronomy 22:12, Matthew 9:20 and 23:5; rabbinic rules (Menachot 41b-42a) are later; no tasselled mantle survives. |
| Women's head covering | the mantle drawn over the head and held closed in front; under it the hair gathered close to the head (a hairnet), not a separate white cloth | Mishnah Ketubot 7:6 and Shabbat 6:1, 6:5 (hairnets, head bands); hairnets from Masada and the Christmas Cave (Shamir and Sukenik 2010); Palmyrene and Dura-Europos women hold the mantle at the chest. |
| Sandals | three-layer leather sole 13 mm, thong between the first and second toe, instep strap, heel strap; no hobnails | Masada and Qumran-area sandals (Yadin 1966; soles 21 to 22 x 5.5 to 6.8 cm); Mishnah Shabbat 6:2. Thickness not published: estimate. |
| Hair and beards | short hair, trimmed beards | 1 Corinthians 11:14; Dura-Europos synagogue paintings; Judaea Capta coins (via Taylor 2018). |
| Skin and colouring | olive-brown skin, dark hair, brown eyes | Taylor (2018) on the population of the region; recoloured from the Rocketbox textures. |
| Reclining at table | on the left side, propped on the left elbow | Pesachim 108a; John 13:23-25. |
| The cushion in the stern | a leather-covered ballast bag under the sleeper's head | Mark 4:38; S. Wachsmann, *The Sea of Galilee Boat* (1995), from a fisherman's account (an analogy, not a find). |
| Asleep in the stern | on his side, knees drawn up, 1.15 m from heels to head so he fits a stern platform of about 1.2 m; his mantle over him | Mark 4:38; the Ginosar boat, 8.27 x 2.30 m, with decks at bow and stern in the reconstruction (Wachsmann 1995); the platform length is an estimate. |
| Burial | linen shroud over head and body, bound with strips, spice stains; the face cloth rolled up apart; carried on a bier | Mark 15:46, John 19:39-40, 20:5-7, 11:44; the Akeldama "Tomb of the Shroud" (Matheson, Gibson et al., PLoS ONE 2009: a plain-weave shroud over head and body); Mishnah Shabbat 23:5. |
| Donkey | about 1.1 m at the withers, the colt 0.86 m; grey with a dark stripe down the back and over the shoulders; a folded mantle as the saddle | Mark 11:2-7, Matthew 21:7; Bronze Age southern Levant donkeys under 1.25 m at the withers (Greenfield et al.). |
| Dove cage | wicker, about 46 cm across | Mark 11:15, John 2:14. No cage survives: invented to the size of the birds. |

## Uncertain or invented

- Width and spacing of clavi on Judean tunics; whether ordinary Galileans wore clavi at all.
- Tzitzit in AD 30: no survivals; the form (a knotted bundle) follows later rabbinic description.
- The men's mantle is drawn narrower (1.05 m) than the surviving mantles (1.4 to 1.6 m) so the cloth simulation hangs it
  to the knee; real mantles were wider and folded.
- Fishermen's working dress (John 21:7): no evidence; they are dressed like other men.
- Women's colours: Roussin's "no red for Jewish women" rests on one rabbinic reading; none of the women wears red.
- Children's clothes: two-panel tunics, no mantle; no Judean child's tunic measured except Khirbet Qazone (Nabataean).
- The donkey's size and the colt's (young donkeys have longer legs for their size than the scaled model).
- The dove cage, the money changer's table and stool: no archaeology; plain period forms.
- The face cloth "rolled up" (entetyligmenon, John 20:7) could also mean folded.
- Rocketbox faces are modern people; skin, hair and eyes are recoloured, features are not changed.
- The men's mantle is built in place along the usual wrap (over the left shoulder, across the back, under the right
  arm, across the front, the end over the left shoulder), the way Greek-style himatia are shown in Dura-Europos
  paintings; how Galilean men wore theirs is not recorded.
- Jesus on the donkey sits astride, as men rode donkeys; fourth- to sixth-century art (the Junius Bassus sarcophagus,
  the Rossano Gospels) shows him seated sideways, a later artistic convention, not evidence for AD 30.
- Jesus' mantle drawn forward over the head follows men covering the head in prayer; whether he wore it so on the road
  or in the boat is not known.
- Women's hair is gathered tight to the head under the mantle; a bun or plait standing off the head is pressed flat
  in the model so the mantle lies close.
- On the donkey his mantle is put on afresh as he sits, not carried up from the standing pose; the way it falls over
  the donkey's flanks is the cloth simulation's.
- Asleep in the stern he lies on the cushion with his knees drawn up, 1.15 m from head to heels (1.3 m with the cushion
  beyond his head); the boat's stern platform length in the Ginosar reconstruction is an estimate. His blanket and
  right arm reach a little past him to the front.
