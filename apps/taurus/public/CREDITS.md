# Credits: Apollo 17

NASA material is in the public domain in the United States. NASA does not endorse this site. No people and no mission photographs are shown, but the crew's voices are heard. Photographs from the mission were used only to check our models against.

- **The ground** (`lm/`, `alsep/`, `shorty/`, `st6/`): made by us (`assets-src/taurus`) from the Lunar Reconnaissance Orbiter Camera's products in NASA's Planetary Data System, which are in the public domain: the Apollo 17 terrain models (2 m and 5 m) and the pictures laid over them (60 cm and 5 m), and the Wide Angle Camera's Hapke-normalised map at 643 nm. Credit: NASA/GSFC/Arizona State University. Terms: https://lroc.im-ldi.com/about/terms
- **The far hills**: SLDEM2015, by the LOLA and SELENE Kaguya teams (Barker and others 2016, https://doi.org/10.1016/j.icarus.2015.07.039), NASA Planetary Data System. Public domain.
- **Where things stand**: I. Haase and others, "Coordinates and Maps of the Apollo 17 Landing Site", Earth and Space Science (2019), https://doi.org/10.1029/2018EA000408. Positions only.
- **The Sun and Earth's places**: worked out with astropy and the IAU's 2015 model of how the Moon turns (`assets-src/taurus/sky.py`).
- **Earth** (`textures/earth.jpg`): VIIRS on NOAA-20, corrected reflectance, 6 April 2026, NASA GIBS / Worldview, part of NASA's Earth Science Data and Information System.
- **The lunar module, Rover, flag, experiments, boulders and stones** (`models/`): our own (`assets-src/taurus/lm.py`, `rover.py`, `props.py`, `rocks.py`).
- **The radio** (`radio/`): NASA's recordings of Gene Cernan, Harrison Schmitt and Mission Control, December 1972, as put online by the Apollo Lunar Surface Journal, https://apollojournals.org/alsj/a17/. Cut and evened out by us. The words on the cards are ours, not the Journal's.
- **The suit's sounds**: made in the browser (`src/sound.js`).
- **Your gloves** (`models/glove.glb`): Astronaut Glove, NASA 3D Resources. Smoothed, given a closed fist and dressed as Apollo's were, by us. Theirs were a different shape.
- **Your suit** (`models/suit*`): our own (`assets-src/taurus/suit`), from NASA's EMU Handbook for Apollo 15 to 17 (CSD-A-789-(1) Rev V) and checked against the mission's photographs.
- **Inside Challenger** (`cabin/`): made from the lunar module cockpit of NASSP (Project Apollo for Orbiter), by its contributors, GNU General Public License version 2 (`cabin/COPYING.txt`), https://github.com/orbiternassp/NASSP, commit a29c4d1b. We cut it down, lit it, changed some pictures (a name and an agency badge painted out, hoses and handles recoloured) and wrote how it works. How it's made, and the source: `assets-src/taurus/cabin` in https://github.com/davo20019/vrtor.io. Its switch, breaker, hatch, fan and pump sounds (`cabin/sound/`) are NASSP's too, under the same licence. The alarm's tone and the rush of air are ours.
- **Challenger's computer** (`agc/`): yaAGC, by Ronald Burkey and the Virtual AGC project, GNU General Public License version 2 or later (`agc/COPYING.txt`), https://github.com/virtualagc/virtualagc, as kept in NASSP; built for the browser from `assets-src/taurus/agc`. The program in it is Luminary 210, written at the MIT Instrumentation Laboratory for NASA, public domain.
- **How the cabin works**: NASA's Apollo Operations Handbook for the lunar module (LMA790-3-LM10), public domain. Grumman's close-out photographs of Challenger's cabin were used only to check against.
- **Tone curve**: Krzysztof Narkowicz's fit of ACES.
