"""Ruled surfaces for the close-up swimmers. See animals.md B.4 and D.1.
Coordinates are fractions of total length, s increasing from the nose to the tail.
Each surface gets its own closed rings, so thin fins retain their section and the
shoulder can move without pulling vertices out of the shell or gill cover.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from sdf import normals


class Body:
  def __init__(self, length):
    self.length = length
    self.vertices, self.faces, self.parts = [], [], []
    self.hinges = []

  def rings(self, part, rows, sides, steps, point):
    rows = np.asarray(rows)
    last = len(rows)-1
    samples = PchipInterpolator(np.arange(len(rows)), rows, axis=0)(np.linspace(0,last,last*steps+1))
    base = len(self.vertices)
    for row in samples:
      self.vertices.extend(point(*row, np.cos(a), np.sin(a)) for a in np.arange(sides)*2*np.pi/sides)
    size = len(samples)*sides
    self.parts.extend([part]*size)
    faces = []
    for i in range(size-sides):
      j = i+1 if (i+1)%sides else i+1-sides
      faces.extend([(i,j,i+sides), (j,j+sides,i+sides)])
    for i in range(1,sides-1):
      faces.extend([(0,i+1,i),(size-sides,size-sides+i,size-sides+i+1)])
    # Set the winding after mirroring a left/right pair.
    faces = np.array(faces)
    a,b,c = np.asarray(self.vertices[base:])[faces].transpose(1,0,2)
    if (a*np.cross(b,c)).sum() < 0:
      faces = faces[:,::-1]
    self.faces.extend(faces+base)

  def trunk(self, part, rows, sides, steps):
    self.rings(part, rows, sides, steps, lambda s,top,bottom,w,c,h:
               (w*c, (top+bottom+h*(top-bottom))*.5, .5-s))

  def eye(self, side, x, y, s, depth, r, sides):
    self.rings(7, [(-1,.06),(-.65,.76),(0,1),(.65,.76),(1,.06)], sides, 1,
               lambda t,w,c,h: (side*(x+depth*w*c),y+r*w*h,.5-s+r*t))

  def finish(self):
    v = np.array(self.vertices)*self.length
    f = np.array(self.faces)
    meta = {'length': self.length}
    if self.hinges:
      meta['hinges'] = self.hinges
    return v, f, normals(v,f), self.parts, meta


# s, half width, crown, outer rim. Used for the texture as well as the geometry.
SHELL = np.array([
  (.218,.006,.036,.035),(.222,.071,.055,.031),(.238,.128,.079,.025),
  (.275,.187,.108,.015),(.337,.242,.136,.005),(.418,.279,.160,-.004),
  (.510,.294,.167,-.010),(.601,.285,.153,-.016),(.693,.254,.124,-.020),
  (.768,.211,.087,-.025),(.836,.154,.052,-.028),(.895,.114,.022,-.028),
  (.941,.072,-.003,-.026),(.961,.033,-.016,-.024),(.965,.005,-.023,-.024)])


def turtle():
  b = Body(1.10)
  # Vaulted carapace, projecting lip, shallow underside. Section rolls back
  # beneath the rim before meeting the softer, paler plastron.
  def shell(s,w,top,rim,c,h):
    # Flatten the section above the projecting edge, tuck under quickly.
    y = rim + (top-rim)*h**1.77 if h>=0 else rim + (.009+(.28*w))*h
    if h<0:
      w *= 1.+.18*h
    return (w*c, y, .5-s)
  b.rings(0, SHELL, 48, 3, shell)
  b.trunk(5, [(.229,.029,-.045,.101),(.28,.036,-.079,.163),(.34,.046,-.101,.198),
              (.48,.046,-.112,.241),(.63,.018,-.113,.228),(.78,.001,-.091,.153),
              (.89,-.019,-.064,.085),(.929,-.028,-.045,.023),(.998,-.031,-.038,.003)],28,2)
  # Blunt upper beak, cheekbones and folded neck. An overlap lets the turtle
  # lift its chin while the shell stays rigid.
  # The upper and lower rhamphotheca meet at a curved, recessed bite
  # line. Flatter sides at the cheek, a lip that overhangs the chin.
  def skull(s,top,bottom,w,c,h):
    cheek = np.clip((.118-s)/.055,0,1)
    y = (top+bottom+h*(top-bottom))*.5
    x = w*np.sign(c)*abs(c)**(1-.25*cheek)
    x *= 1-.042*cheek*np.exp(-((y-.016)/.013)**2-((s-.05)/.014)**2)
    return x,y,.5-s
  b.rings(6,[(0,.012,-.007,.009),(.004,.024,-.008,.024),(.014,.031,-.012,.035),
             (.027,.037,-.019,.044),(.047,.048,-.026,.054),(.067,.052,-.033,.059),
             (.092,.051,-.045,.061),(.12,.043,-.047,.056),(.148,.028,-.045,.049),
             (.171,.023,-.044,.046),(.198,.025,-.05,.053),(.235,.028,-.061,.069),
             (.302,.019,-.066,.108)],44,4,skull)
  b.trunk(8,[(.005,-.004,-.013,.012),(.012,.001,-.023,.025),(.028,.002,-.032,.035),
             (.049,.002,-.039,.043),(.071,.001,-.043,.047),(.092,-.003,-.043,.044),
             (.12,-.012,-.039,.037),(.142,-.024,-.036,.019)],32,3)
  for side in (1,-1):
    # Shallow cornea within an elliptical lid angled slightly forward.
    def lid(d,r,c,h):
      u,v = .013*r*c,.0105*r*h
      return (side*(.05+.88*d-.42*u-.16*v),.016+v+.16*d,.45+.42*d+.90*u)
    b.rings(6,[(-.006,1.62),(.002,1.33),(.004,1.06),(.003,.92),(-.006,.9)],24,1,lid)
    b.rings(7,[(-.005,1),(.003,.96),(.005,.77),(.006,.45),(.0065,.02)],24,1,lid)

  # x, y, distance aft, half chord, thickness. Broad shoulder, swept wrist,
  # then a much thinner blade. Hind paddles trail alongside the tail.
  for side in (1,-1):
    b.rings(1 if side>0 else 2, [
      (.125,-.032,.295,.04,.027),(.188,-.037,.292,.06,.037),
      (.247,-.042,.289,.057,.032),(.311,-.049,.291,.068,.022),
      (.381,-.055,.306,.076,.018),(.461,-.064,.334,.066,.015),
      (.533,-.077,.377,.052,.012),(.59,-.091,.421,.034,.009),
      (.621,-.099,.454,.019,.006),(.628,-.103,.469,.002,.002)],16,3,
      lambda x,y,s,w,r,c,h: (side*x,y+r*h+.09*w*c,.5-s+w*c))
    b.hinges.append({'at':[side*.2134,-.04,.2277], 'axis':[0,side*.12,side*.9928],
                     'out':[side,0,0], 'blend':side*.131, 'amp':.82})

  for side in (1,-1):
    b.rings(3 if side>0 else 4, [
      (.72,.089,-.046,.036,.023),(.796,.128,-.057,.049,.024),(.86,.152,-.059,.062,.016),
      (.91,.165,-.057,.066,.011),(.956,.16,-.046,.055,.009),
      (.984,.175,-.038,.032,.006), (1,.187,-.035,.002,.001)],16,3,
      lambda s,x,y,w,r,c,h: (side*(x+c*w),y+r*h-.19*c*w,.5-s))
    b.hinges.append({'at':[side*.138,-.056,-.29], 'axis':[0,side,0], 'out':[0,0,-1],
                     'blend':side*.088, 'amp':.18,'offset':1.6})
  return b.finish()


def surgeonfish():
  b = Body(.33)
  b.trunk(0, [(0,.008,-.011,.008),(.023,.025,-.022,.021),(.067,.109,-.038,.040),
              (.113,.174,-.060,.053),(.196,.227,-.094,.065),(.315,.267,-.113,.074),
              (.42,.275,-.115,.071),(.54,.253,-.102,.061),(.645,.21,-.074,.05),
              (.735,.134,-.032,.033),(.793,.087,.016,.021),(.827,.078,.029,.011)],20,2)
  # Low dorsal, anal and shallowly forked caudal fins.
  b.trunk(1,[(.182,.215,.186,.004),(.241,.285,.219,.01),(.386,.328,.25,.009),
             (.54,.31,.228,.009),(.694,.238,.146,.007),(.766,.141,.10,.002)],8,2)
  b.trunk(2,[(.435,-.10,-.103,.003),(.506,-.093,-.15,.012),
             (.619,-.065,-.137,.009),(.742,-.017,-.069,.007),(.761,-.018,-.021,.002)],8,2)
  b.rings(3, [(-.12,.985,1,.002),(-.045,.856,.969,.006),(.05,.759,.938,.008),
              (.134,.848,.966,.006),(.21,.987,1,.002)],10,3,
          lambda y,start,end,r,c,h: (r*c,y,.5-(start+end+h*(end-start))*.5))
  for side in (1,-1):
    b.eye(side,.041,.121,.118,.011,.020,10)
    b.rings(4 if side>0 else 5, [(.215,.056,.04,.014,.008),(.278,.076,.031,.046,.009),
             (.366,.107,.005,.044,.006),(.432,.121,-.024,.002,.001)],8,2,
            lambda s,x,y,w,r,c,h: (side*(x+r*c),y+h*w,.5-s+.32*h*w))
  return b.finish()
