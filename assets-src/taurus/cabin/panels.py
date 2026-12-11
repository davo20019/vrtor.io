"""What's drawn on the panels, put right for Challenger (LM-12) from its close-out photographs: labels, decals and scales.
Places are in 1400ths of the sheet."""
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

K = 4096 / 1400
FUTURA = '/System/Library/Fonts/Supplemental/Futura.ttc'
WHITE, BLACK, DECAL = (236, 236, 232), (6, 6, 6), (44, 40, 36)


class Sheet:
    def __init__(self, im):
        self.im = im.convert('RGB')
        self.d = ImageDraw.Draw(self.im)

    def px(self, *a):
        return [v * K for v in a]

    def wipe(self, x0, y0, x1, y1):
        """Whatever's drawn there painted out, from the panel round it."""
        a, b, c, e = (round(v) for v in self.px(x0, y0, x1, y1))
        m = 24
        q = np.asarray(self.im)[b - m:e + m, a - m:c + m].copy()
        hole = np.zeros(q.shape[:2], np.uint8)
        part = q[m:-m, m:-m].astype(int)
        l = part.mean(-1)
        hole[m:-m, m:-m] = (np.abs(l - np.median(l[(l > 95) & (l < 160)]) if ((l > 95) & (l < 160)).any() else l) > 9) | (np.ptp(part, axis=-1) > 24)
        hole = cv2.dilate(hole, np.ones((5, 5), np.uint8))
        self.im.paste(Image.fromarray(cv2.inpaint(q, hole, 4, cv2.INPAINT_TELEA)), (a - m, b - m))

    def strip(self, x0, y0, x1, y1, at):
        """Painted over with what's at `at` along the same shelf."""
        a, b, c, e = (round(v) for v in self.px(x0, y0, x1, y1))
        k = round(at * K)
        self.im.paste(Image.fromarray(np.repeat(np.median(np.asarray(self.im)[b:e, k - 4:k + 5], 1).astype(np.uint8)[:, None], c - a, 1)), (a, b))

    def fill(self, x0, y0, x1, y1, at):
        """A plain patch of the panel, the colour it is at `at`."""
        x, y = (round(v) for v in self.px(*at))
        col = np.median(np.asarray(self.im)[y - 8:y + 9, x - 8:x + 9].reshape(-1, 3), 0)
        self.d.rectangle(self.px(x0, y0, x1, y1), fill=tuple(int(v) for v in col))

    def stretch(self, box, to):
        a, b = ([round(v) for v in self.px(*q)] for q in (box, to))
        self.im.paste(self.im.crop(a).resize((b[2] - b[0], b[3] - b[1])), (b[0], b[1]))

    def text(self, x, y, s, size=5.0, fill=WHITE, anchor='mm'):
        """`size`: how tall a capital is."""
        f = ImageFont.truetype(FUTURA, round(size * K / 0.74))
        for i, t in enumerate(s.split('|')):
            self.d.text(self.px(x, y + i * size * 1.75), t, font=f, fill=fill, anchor=anchor)

    def decal(self, x0, y0, x1, y1, s, size=4.6, fill=DECAL):
        self.d.rounded_rectangle(self.px(x0, y0, x1, y1), radius=1.6 * K, fill=fill)
        n = s.count('|')
        self.text((x0 + x1) / 2, (y0 + y1) / 2 - n * size * 0.875, s, size)

    def line(self, *pts, width=0.95):
        p = [(x * K, y * K) for x, y in pts]
        w = round(width * K)
        self.d.line(p, fill=WHITE, width=w, joint='curve')
        for x, y in p:
            self.d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=WHITE)

    def copy(self, box, to):
        a = [round(v) for v in self.px(*box)]
        self.im.paste(self.im.crop(a), tuple(round(v) for v in self.px(*to)))

    def screw(self, x, y, r=3.4):
        for k, c in ((1.5, (150, 149, 146)), (1.25, (176, 175, 170)), (0.8, (92, 91, 88)), (0.62, (134, 133, 129))):
            self.d.ellipse(self.px(x - r * k, y - r * k, x + r * k, y + r * k), fill=c)
        self.d.line(self.px(x - r * 0.5, y, x + r * 0.5, y), fill=(70, 69, 66), width=4)

    def grey(self):
        """The panels' paint, a plain grey (the simulator's is a little purple); and the cloth patches, cream."""
        q = np.asarray(self.im).astype(np.float32)
        hi, lo = q.max(-1), q.min(-1)
        m = (hi - lo < 12) & (hi > 60) & (hi < 200)
        q[m] = q[m] * np.array([0.985, 1.0, 0.975])
        r, g, b = q[..., 0], q[..., 1], q[..., 2]
        pink = (r > 170) & (r - g > 14) & (r - g < 60) & (g - b > -8) & (g - b < 32) & (b > 120)
        l = q.mean(-1)
        q[pink] = np.stack([l * 1.06, l * 1.01, l * 0.88], -1)[pink]
        self.im = Image.fromarray(np.clip(q, 0, 255).astype(np.uint8))
        self.d = ImageDraw.Draw(self.im)


def front(im):
    """Sheet 0: panels 1 to 6."""
    s = Sheet(im)
    s.grey()
    # Other crews' notes, not on Challenger's: the tank readings by the monitors, and the stripe round ENG ARM.
    for box in ((342, 645.2, 381, 654), (440, 648, 486, 659), (339, 673.5, 377, 684), (448, 683, 493, 694), (362, 712, 399, 723), (361, 741, 388, 752), (96, 697, 136, 703.5), (96, 701, 101, 762),
                (588, 656, 621, 666), (577, 666, 621, 681), (577, 681, 621, 699.5), (815, 661, 855, 673)):
        s.wipe(*box)
    s.line((94.3, 688), (94.3, 752))
    s.strip(95, 763.5, 138, 772, 145)
    s.stretch((386, 728, 397, 734), (386, 734, 397, 756))
    s.stretch((479, 664, 494, 672), (479, 646, 494, 664))
    s.stretch((479, 664, 494, 672), (479, 672, 494, 700))
    s.stretch((509, 690, 521, 696), (509, 658, 521, 690))
    s.fill(521, 659, 537, 675, (524, 650))
    s.line((382, 646.5), (364, 646.5), (364, 659))
    s.wipe(368, 649.5, 412, 658)
    s.text(391, 653.7, 'SUPCRIT PRESS', 3.9)
    s.wipe(424, 649.5, 486, 657.5)
    s.wipe(374, 656, 394, 662.5)
    s.text(384, 660, 'AMB', 3.9)
    s.text(437, 653.7, 'TEMP 1', 3.9)
    s.wipe(373, 674, 385.5, 684)
    s.text(380.3, 679, 'OFF', 3.9)
    s.line((577.8, 674), (580.5, 671.5), width=0.7)
    s.line((586.5, 687.5), (590, 686.8), width=0.7)
    s.text(599, 669.2, 'FUEL MANF', 3.9)
    s.text(598.5, 683.7, 'OXID|MANF', 3.9)
    # The oxygen and water monitor has a stop for each of the two descent tanks (J missions).
    cx, cy = 898, 682
    q = np.asarray(s.im).copy()
    x0, y0 = round(895 * K), round(643 * K)
    part = q[y0:round(690 * K), x0:round(948 * K)]
    yy, xx = np.mgrid[:part.shape[0], :part.shape[1]]
    far = np.hypot(xx + x0 - cx * K, yy + y0 - cy * K) > 29.3 * K
    hole = cv2.dilate((far & (part.min(-1) > 165)).astype(np.uint8), np.ones((5, 5), np.uint8))
    q[y0:round(690 * K), x0:round(948 * K)] = cv2.inpaint(part.copy(), hole, 4, cv2.INPAINT_TELEA)
    s.im = Image.fromarray(q)
    s.d = ImageDraw.Draw(s.im)
    for a, t, x, y, an in ((15, 'DES 1', 907, 648, 'lm'), (45, 'DES 2', 925, 655, 'lm'), (75, 'ASC 1', 931, 668, 'lm'), (105, 'ASC 2', 931, 689, 'lm')):
        u, v = np.sin(np.radians(a)), -np.cos(np.radians(a))
        s.line((cx + u * 29.5, cy + v * 29.5), (cx + u * 33.5, cy + v * 33.5), width=0.7)
        s.text(x, y, t, 3.9, anchor=an)
    # Its gauge, with the paper scales stuck on for them.
    s.decal(822, 391, 842, 399, '±20%', 4.2)
    s.decal(817, 369, 835, 376, '×10', 4.0)
    # Panel 3's notes.
    for box in ((512, 912, 548, 921.5), (511, 934, 548, 943), (609, 910, 654, 922), (609, 977, 646, 986), (533, 800, 552, 828), (205, 978, 272, 1001), (671, 850, 710, 858)):
        s.wipe(*box)
    s.fill(602.3, 797, 622, 869, (640, 880))
    s.line((530, 905), (530, 948))
    s.decal(612, 876, 632, 897, '3', 12)
    s.decal(532, 793, 549, 869, '', 4)
    s.text(540.5, 800, 'QUAD|TEMP|°F', 3.6)
    for y, t in ((824, '260'), (833, '200'), (843, '100'), (853, '0'), (861, '−60')):
        s.text(546, y, t, 4.0, anchor='rm')
    s.decal(205, 971, 270, 1001, '', 4)
    s.text(237, 978, 'T   S', 6.5)
    s.text(237, 985.5, 'AOT (000,283)|+X (180,270)|−Z (180,000)', 3.9)
    s.text(690, 853.6, 'RCS SYS A/B-2', 3.9)
    for x0, y0, x1, y1, t in ((375, 798.5, 399, 820, 'FDAI|14.4'), (375, 827, 399, 844, 'FDAI|1.7')):
        s.decal(x0, y0, x1, y1, t, 4.2)
    s.decal(353, 788.5, 388, 797, 'AGS ATT', 4.2)
    # The contact lights, unlit: a blue-grey lens. The alarms, unlit: dark letters on a grey-brown face.
    for x, y in ((227.5, 289), (937, 824)):
        s.d.ellipse(s.px(x - 13, y - 13, x + 13, y + 13), fill=(92, 110, 138))
        s.d.ellipse(s.px(x - 10, y - 11, x + 8, y + 7), fill=(104, 122, 150))
    for x in (36, 962):
        s.d.rectangle(s.px(x - 16, 403, x + 16, 438), fill=(86, 79, 72))
        s.text(x, 417, 'MASTER|ALARM', 5.6, fill=(40, 35, 31))
    # The altitude tape, as the photograph has it: what moves past the two arrows. (Stopped by the landing, power off.)
    s.d.rectangle(s.px(288, 417.5, 324, 543), fill=(14, 14, 14))
    s.d.rectangle(s.px(333, 417.5, 367, 543), fill=(232, 229, 214))
    s.text(306, 423, 'RANGE|ALT', 3.6, fill=(70, 68, 62))
    s.text(350, 423, 'RANGE RATE|ALT RATE', 3.2, fill=(120, 116, 104))
    for k in range(5):
        y = 490 - k * 11.5
        s.line((316, y), (324, y), width=0.7)
        s.text(313, y, str(k * 10), 4.4, anchor='rm')
        if k < 4:
            s.line((319, y - 5.75), (324, y - 5.75), width=0.6)
            s.text(296, y - 5.75, 'FT', 3.6)
    ink = lambda *a, **k: s.d.line(s.px(*a), fill=(16, 16, 16), width=3)
    for k in range(-4, 5):
        y = 490 - k * 12
        if not 432 < y < 540:
            continue
        ink(334, y, 341, y)
        ink(334, y - 6, 338, y - 6)
        s.text(345, y, str(abs(k * 5)), 4.6, fill=(16, 16, 16), anchor='lm')
        s.text(359, y - 6, 'FPS', 3.4, fill=(16, 16, 16))
    s.d.polygon(s.px(329, 490, 333.5, 487.5, 333.5, 492.5), fill=WHITE)
    return s.im


def sides(im):
    """Sheet 1: panels 8, 11, 12, 14 and 16."""
    s = Sheet(im)
    s.grey()
    # ---- panel 11
    s.strip(288, 80, 317, 100, 282)
    s.strip(284.5, 103, 318, 131, 326)
    s.screw(303, 116)
    s.strip(462, 81.5, 495, 89.5, 456)
    s.text(478, 85.4, 'MISSION', 3.9)
    # Row 3: the urine line's heater, among the heaters.
    s.strip(20, 134, 76, 161, 18)
    s.text(43.5, 150.8, 'URINE|LINE', 3.9)
    s.line((33, 146), (33, 138.9), (78, 138.9))
    # Row 5: DES He REG/VENT, alone at the front.
    s.strip(846, 310.5, 978, 374, 838)
    s.strip(512, 190, 582, 214, 500)
    s.text(960, 296.5, 'DES He|REG/VENT', 3.9)
    s.line((941, 294), (941, 287), (946, 287), width=0.8)
    s.line((974, 287), (979, 287), (979, 294), width=0.8)
    s.text(960, 287, 'PROPUL', 3.9)
    for x in (653, 697, 741, 785, 829, 887):
        s.screw(x, 328, 3.0)
    # Decals.
    s.decal(477, 68, 518, 80, 'MODE SELECT|LR/AGS', 3.9)
    s.decal(418, 125.5, 474, 136.5, 'AUTO IGN/STG EXCEPT|W/ENG ARM', 3.4)
    s.decal(477, 125.5, 502, 136.5, 'PGNS|3-AXIS', 3.4)
    s.decal(505, 125.5, 550, 136.5, 'APS ON/STG|SIG TO ED A', 3.4)
    s.decal(586, 125.5, 640, 136.5, 'AGS PULSE/DIR|HARDOVER/+X', 3.4)
    s.decal(680, 125.5, 736, 136.5, 'DPS AUTO/MAN|START', 3.4)
    s.decal(820, 58, 866, 68, 'GMBL DRIVE|MAN THROT >90', 3.1)
    s.decal(250, 58, 270, 68, 'FDAI|BALL', 3.4)
    # ---- panel 16
    s.strip(779, 389, 917, 443, 776)
    s.strip(222, 390, 250, 408, 218)
    s.strip(221, 411, 251, 440, 214)
    s.screw(235.5, 425)
    s.strip(510, 471.5, 535, 481, 507)
    s.text(522, 475.2, '(AGS)', 3.9)
    s.strip(99, 583, 107.5, 598, 90)
    s.line((62, 595), (62, 587.4), (108, 587.4))
    s.text(84, 593.5, 'MESA', 3.9)
    s.decal(64, 598, 104, 611, 'OPEN IN|EVA 2 POST', 4.0)
    s.im.paste(s.im.crop([round(v) for v in s.px(108, 613, 148, 645)]), tuple(round(v) for v in s.px(64.4, 613)))
    # ---- panel 14: as the photographs have it
    s.strip(366, 671.5, 604, 681.5, 460)
    for x, t in ((383, 'LMP BAT 1'), (431, 'LMP BAT 2'), (487, 'CDR BAT 3'), (535, 'CDR BAT 4'), (583, 'LUNAR BAT')):
        s.text(x, 677, t, 4.0)
    s.line((559.5, 674), (559.5, 680), width=0.7)
    # Hi and lo are the upper and lower switches: there's no bracket over either.
    for y in (703.5, 752):
        s.strip(369, y, 374, y + 17, 366.5)
        s.strip(556, y, 564, y + 17, 570)
        s.wipe(368, y, 566, y + 9)
    # (The board carried on to the right, over the lower row.)
    s.fill(563, 711, 602.5, 800, (500, 712))
    s.stretch((604, 712, 610.5, 732), (604, 732, 610.5, 800))
    s.stretch((415, 799, 425, 803.5), (553, 799, 610.5, 803.5))
    s.fill(408, 753.5, 513, 798, (500, 712))
    s.fill(510, 745, 513, 762, (500, 712))
    # The lunar battery's two switches, drawn like the rest.
    for y in (717, 766.5):
        s.text(583, y, 'ON', 3.9)
        s.text(583, y + 29, 'OFF/RESET', 3.9)
    # DES BATS: its flag, and CONNECT or DEADFACE.
    s.line((409, 797), (409, 758.5), (441, 758.5))
    s.line((482, 758.5), (511, 758.5), (511, 797))
    s.text(461, 758.5, 'DES BATS', 4.2)
    s.text(487, 766.5, 'CONNECT', 3.9)
    s.text(487, 795.5, 'DEADFACE', 3.9)
    s.copy((421, 681, 442, 705), (421, 768))
    for x in (417, 446):
        s.screw(x, 780, 1.6)
    # Feeds: the pilot's (LMP) and the commander's.
    for x0, x1, t, u in ((630, 660, 'LMP FEED', 668), (781, 812, 'LMP FEED', 768)):
        s.strip(x0, 690, x1, 697, u)
        s.text((x0 + x1) / 2, 693.8, t, 3.9)
    s.decal(230, 751, 253, 764, '>25', 4.4)
    s.wipe(335, 738, 362, 750)
    # The monitor, with a place for the lunar battery: eleven stops, thirty degrees apart.
    cx, cy = 307.5, 716
    q = np.asarray(s.im).copy()
    yy, xx = np.mgrid[:4096, :4096][:, round(668 * K):round(752 * K), round(255 * K):round(361 * K)]
    d = np.hypot(xx / K - cx, yy / K - cy)
    edge = xx / K > 341 + (yy / K - 658) * 0.40
    ring = (d > 29.8) & (d < 60) & (yy / K > 668.5) & (yy / K < 749) & ~edge & (xx / K > 258) | (np.abs(xx / K - 290) < 13) & (np.abs(yy / K - 747.5) < 3.6)
    col = np.median(q[round(700 * K):round(712 * K), round(236 * K):round(250 * K)].reshape(-1, 3), 0)
    part = q[round(668 * K):round(752 * K), round(255 * K):round(361 * K)]
    part[ring] = col
    q[round(668 * K):round(752 * K), round(255 * K):round(361 * K)] = part
    s.im = Image.fromarray(q)
    s.d = ImageDraw.Draw(s.im)
    for a, t in ((210, 'ED/OFF'), (240, '1'), (270, '2'), (300, '3'), (330, '4'), (0, 'LUN'), (30, '5'), (60, '6'), (90, 'CDR'), (120, 'LMP'), (150, 'AC')):
        u, v = np.sin(np.radians(a)), -np.cos(np.radians(a))
        s.line((cx + u * 30, cy + v * 30), (cx + u * 33, cy + v * 33), width=0.7)
        R = 37.5 if len(t) == 1 else 39 if a == 0 else 41
        s.text(cx + u * R, cy + v * 37.5, t, 3.9)
    s.text(cx - 38, cy - 33, 'BAT', 3.9)
    s.text(cx + 34, cy + 33, 'BUS', 3.8)
    # ---- panel 12: other crews' notes off
    # ---- the heaters' box, on panel 8's board aft (drawn on an empty part of the sheet)
    x0, y0 = 2860, 1660
    col = tuple(int(v) for v in np.median(np.asarray(s.im)[round(50 * K):round(80 * K), round(1000 * K):round(1010 * K)].reshape(-1, 3), 0))
    s.d.rectangle([x0 + 40, y0 + 440, x0 + 650, y0 + 700], fill=col)
    at = lambda x, y: ((x0 + x) / K, (y0 + y) / K)
    s.line(at(60, 698), at(111, 545), at(150, 508), at(200, 508))
    s.line(at(390, 508), at(500, 508), at(540, 545), at(592, 698))
    s.text(*at(295, 508), 'HTR CONT', 5)
    s.text(*at(202, 546), 'MESA', 4.8)
    s.text(*at(202, 568), 'HI', 4.6)
    s.text(*at(202, 662), 'LO', 4.6)
    s.text(*at(384, 540), 'URINE LINE', 4.8)
    s.text(*at(384, 566), 'HTR 1', 4.6)
    s.text(*at(384, 662), 'HTR 2', 4.6)
    s.text(*at(440, 608), 'OFF', 4.6, anchor='lm')
    return s.im
