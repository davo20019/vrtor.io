// The subjects' pages, in the order the sitemap lists them. A new subject adds its own here
// (docs/adding-a-subject.md); one without a page opens straight into its 3D.
import giza from './giza.js';
import wall from './wall.js';
import taj from './taj.js';
import mpc from './mpc.js';
import rms from './rms.js';
import apo from './apo.js';
import spc from './spc.js';
import iss from './iss.js';
import brain from './brain.js';
import peak from './peak.js';
import taurus from './taurus.js';
import dino from './dino.js';
import deep from './deep.js';
import uni from './uni.js';
import ecl from './ecl.js';
import moon from './moon.js';
import hole from './hole.js';
import sol from './sol.js';
import fly from './fly.js';
import jump from './jump.js';
import soar from './soar.js';
import pomp from './pomp.js';
import teno from './teno.js';
import tut from './tut.js';
import nine from './nine.js';
import galilee from './galilee.js';
import jerusalem from './jerusalem.js';
import lombard from './lombard.js';
import orca from './orca.js';
import bdy from './bdy.js';
import hrt from './hrt.js';
import cel from './cel.js';
import mona from './mona.js';
import sacre from './sacre.js';
import starry from './starry.js';
import cena from './cena.js';
import david from './david.js';
import scream from './scream.js';
import wave from './wave.js';
import sistine from './sistine.js';
import bayeux from './bayeux.js';
import qin from './qin.js';
import bosch from './bosch.js';
import pearl from './pearl.js';
import saturn from './saturn.js';
import cyb from './cyb.js';
import rds from './rds.js';
import aif from './aif.js';
import snd from './snd.js';
import gal from './gal.js';

export const PAGES = Object.fromEntries(
  [giza, wall, taj, mpc, lombard, rms, apo, iss, moon, hole, sol, spc, fly, jump, soar, orca, bdy, hrt, cel, mona, sacre, starry, cena, david, scream, wave, sistine, bayeux, qin, bosch, pearl, saturn, cyb, rds, ecl, uni, deep, gal, dino, taurus, pomp, teno, tut, nine, galilee, jerusalem, peak, brain, aif, snd].map((p) => [p.code, p]),
);
