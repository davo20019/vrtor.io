// The subject apps in apps/, in one place. The root build, deploy and dev scripts read this list,
// so a new subject is added here once (see docs/adding-a-subject.md).
// `port` is where `npm run dev` serves that app's Worker locally; its inspector is port + 450.
// The home Worker (apps/home) routes to each through a service binding, so every subject is
// deployed before it.
export const SUBJECTS = [
  { code: 'spc', port: 8791 },
  { code: 'taj', port: 8792 },
  { code: 'mpc', port: 8793 },
  { code: 'apo', port: 8794 },
  { code: 'fly', port: 8795 },
  { code: 'orca', port: 8796 },
  { code: 'geo', port: 8797 },
  { code: 'jump', port: 8798 },
  { code: 'cyb', port: 8799 },
  { code: 'snd', port: 8800 },
  { code: 'rds', port: 8801 },
  { code: 'bdy', port: 8802 },
  { code: 'aif', port: 8803 },
  { code: 'cel', port: 8804 },
  { code: 'hrt', port: 8805 },
  { code: 'mona', port: 8806 },
  { code: 'sacre', port: 8807 },
  { code: 'giza', port: 8808 },
  { code: 'wall', port: 8814 },
  { code: 'starry', port: 8809 },
  { code: 'cena', port: 8810 },
  { code: 'wave', port: 8811 },
  { code: 'david', port: 8812 },
  { code: 'scream', port: 8813 },
  { code: 'rms', port: 8815 },
  { code: 'hole', port: 8816 },
  { code: 'moon', port: 8817 },
  { code: 'sol', port: 8818 },
  { code: 'sistine', port: 8819 },
  { code: 'bayeux', port: 8820 },
  { code: 'saturn', port: 8821 },
  { code: 'qin', port: 8822 },
  { code: 'bosch', port: 8823 },
  { code: 'pearl', port: 8824 },
  { code: 'iss', port: 8825 },
  { code: 'ecl', port: 8830 },
  { code: 'uni', port: 8832 },
  { code: 'deep', port: 8826 },
  { code: 'dino', port: 8828 },
  { code: 'taurus', port: 8827 },
  { code: 'peak', port: 8829 },
  { code: 'brain', port: 8831 },
  { code: 'gal', port: 8833 },
];

export const HOME = { code: 'home', port: 8790 };

export const inspectorPort = (app) => app.port + 450;
