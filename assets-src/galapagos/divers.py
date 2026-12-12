"""Galápagos sea lion and penguin. See animals.md D.2 and D.3 for measurements.
Body coordinates and parts match swimmers.py. Parts 1..4 are paired limbs,
5 whiskers, 6 nose or bill, 7 eye, 8 pinna, 9 whisker pad, 10 lower jaw.
"""
import numpy as np
from swimmers import Body


def forelimb(body, side, sections, joint, amplitude, sides):
  # Rounded leading edge, thin trailing edge. The wrist sits slightly lower.
  body.rings(1 if side>0 else 2, sections, sides, 3,
             lambda x,y,s,w,r,c,h: (x*side, y+r*h*(1+.41*c)+.075*w*c, .5-s+w*c))
  x,y,s = joint
  body.hinges.append({'at':[side*x*body.length,y*body.length,(.5-s)*body.length],
                      'out':[side,0,0], 'blend':side*.065*body.length,
                      'axis':[0,0,side], 'amp':amplitude})


def hindlimb(body, side, sections, joint, toes, length):
  # A continuous web with ridges down the digits and a scalloped edge.
  def web(s,x,y,w,r,angle,c,h):
    digit = .5+.5*np.cos((toes-1)*np.pi*(1+c))
    fan = np.clip((s-joint)/length,0,1)
    u = c*w
    v = h*r*(1+fan*.23*digit)
    return (side*(x+u*np.cos(angle)-v*np.sin(angle)),y+u*np.sin(angle)+v*np.cos(angle),
            .5-s+fan**4*(1-digit)*.015)
  body.rings(3 if side>0 else 4, sections, 32 if toes==5 else 20, 2, web)
  s,x,y = sections[1][:3]
  body.hinges.append({'at':[side*x*body.length,y*body.length,(.5-s)*body.length],
                      'axis':[1,0,0], 'amp':.13, 'out':[0,0,-1],
                      'offset':.75+side*.31,'blend':side*.047*body.length})


def vibrissae(b, side, rng):
  # The roots lie inside the cheek. A taper along each curve keeps even
  # the long outer whiskers fine. Mean diameter under one millimetre.
  for j in range(3):
    for i in range(6):
      y = -.003-.0048*j + rng.uniform(-.001,.001)
      x = .013+.0014*i
      s = .009+.0036*i+.001*j
      length = (.032+.0062*i)*rng.uniform(.86,1.12)
      dip = rng.uniform(-.13,.12)+.225*j
      def hair(t,c,h):
        r = .00041*(1-.89*t)
        return (side*(x+length*t*.85), y-length*(dip*t+.175*t*t)+h*r,
                .5-s+length*(.22*t-.71*t*t)+c*r)
      b.rings(5, [[0],[1]], 4, 6, hair)


def sealion():
  b = Body(1.5)
  # Short muzzle, forehead rising behind the eyes, a shallow hollow just
  # behind the ears, then a long mobile neck flowing into the chest.
  b.trunk(0, [
    (.008,.005,-.012,.012),(.019,.014,-.018,.022),(.036,.019,-.022,.025),
    (.047,.023,-.024,.026),(.058,.034,-.028,.031),(.073,.047,-.032,.040),
    (.09,.053,-.036,.046),(.112,.052,-.043,.047),(.143,.047,-.048,.046),
    (.18,.052,-.059,.052),(.23,.064,-.073,.069),(.305,.082,-.088,.086),
    (.391,.09,-.093,.092),(.5,.083,-.081,.084),(.625,.066,-.059,.065),
    (.745,.044,-.042,.048),(.82,.03,-.03,.038),(.874,.017,-.019,.033),
    (.914,.008,-.01,.020),(.955,.001,-.004,.003)],36,3)
  b.trunk(10,[(.012,-.012,-.018,.008),(.023,-.011,-.026,.019),
              (.052,-.012,-.032,.024),(.084,-.018,-.034,.026),(.113,-.022,-.033,.020)],20,2)
  # Wedge-shaped nose, broadest above the nostrils.
  b.rings(6,[(0,.006,.004),(.004,.012,.008),(.012,.014,.009),(.022,.011,.005)],20,3,
          lambda s,w,r,c,h: (c*w*(.84+.33*h),.003+h*r,.5-s))
  rng = np.random.default_rng(947)
  for side in (1,-1):
    b.rings(9,[(.004,.009,.006,.006),(.010,.012,.011,.010),(.022,.014,.013,.013),
               (.037,.012,.014,.014),(.055,.012,.011,.012),(.064,.011,.006,.005)],18,2,
            lambda s,x,w,r,c,h: (side*(x+w*c),-.006+r*h,.5-s))
    # Shallow corneal dome facing forward and out, with a raised lid margin.
    def socket(d,r,c,h):
      u,v = .011*r*c,.0086*r*h
      return (side*(.032+.75*d-.57*u-.28*v),.019+.36*d+.93*v,.433+.55*d+.82*u-.21*v)
    b.rings(7,[(-.005,1),(.001,.98),(.003,.74),(.004,.4),(.0044,.03)],20,1,socket)
    b.rings(0,[(-.004,1.44),(.0015,1.21),(.0022,1.02),(.001,.94),(-.004,.93)],20,1,socket)
    b.rings(8,[(.114,.041,.017,.005),(.123,.047,.016,.006),(.141,.052,.012,.004),(.15,.053,.01,.001)],
            10,2,lambda s,x,y,r,c,h: (side*(x+.72*r*c),y+r*h,.5-s))
    vibrissae(b, side, rng)
    forelimb(b,side,[(.043,-.028,.266,.036,.018),(.079,-.038,.263,.063,.024),
        (.121,-.045,.268,.054,.017),(.181,-.05,.288,.051,.012),(.234,-.053,.312,.042,.009),
        (.279,-.055,.339,.033,.007),(.308,-.056,.367,.019,.004),(.316,-.055,.38,.002,.001)],
        (.074,-.039,.264),.62,16)
  for side in (1,-1):
    hindlimb(b,side,[(.78,.019,-.004,.019,.012,.2),(.84,.026,-.005,.025,.017,.38),
        (.882,.036,-.01,.024,.013,.71),(.943,.045,-.014,.036,.007,1.03),
        (1.016,.052,-.013,.048,.004,1.24),(1.042,.054,-.012,.047,.001,1.3)],.84,5,.20)
  return b.finish()


def penguin():
  b = Body(.53)
  b.trunk(0,[(.075,.013,-.012,.012),(.094,.029,-.021,.028),(.111,.048,-.033,.04),(.133,.057,-.042,.05),
      (.166,.061,-.049,.053),(.21,.055,-.052,.052),(.272,.061,-.067,.062),
      (.34,.082,-.089,.086),(.464,.103,-.112,.101),(.568,.106,-.115,.103),
      (.681,.092,-.104,.09),(.786,.067,-.078,.065),(.861,.044,-.037,.044),
      (.931,.023,-.009,.027),(.992,.016,.011,.012)],28,3)
  # Hook on the upper mandible, with the lower mandible set back.
  b.trunk(6,[(0,-.003,-.010,.001),(.011,.005,-.006,.006),(.036,.010,-.003,.009),
             (.077,.017,-.003,.016),(.105,.028,-.006,.032),(.127,.018,-.007,.027)],16,2)
  b.trunk(10,[(.008,-.004,-.007,.003),(.027,-.002,-.013,.008),(.076,-.001,-.016,.014),
              (.107,.004,-.021,.032),(.135,.005,-.02,.024)],14,2)
  for side in (1,-1):
    b.eye(side,.046,.016,.133,.007,.011,14)
    forelimb(b,side,[(.058,.013,.36,.038,.02),(.098,.007,.366,.048,.018),
        (.16,.002,.382,.045,.013),(.236,-.005,.408,.04,.010),(.31,-.016,.45,.034,.007),
        (.353,-.024,.486,.017,.004),(.361,-.026,.501,.002,.001)],(.084,.008,.358),1.,12)
  for side in (1,-1):
    hindlimb(b,side,[(.764,.038,-.043,.017,.011,.1),(.82,.042,-.046,.022,.016,.17),
          (.875,.042,-.042,.014,.011,.31),(.925,.043,-.034,.021,.006,.5),
          (.984,.044,-.027,.031,.004,.59),(1,.043,-.025,.029,.001,.61)],.82,3,.18)
  return b.finish()
