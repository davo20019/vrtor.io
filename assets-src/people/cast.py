"""Who the people are: which Rocketbox head each figure keeps, the body under the clothes, size, colouring and dress.

Heights: men average 1.66 m and women about 1.47 to 1.53 m in Roman-period Judea (skeletal series, see CREDITS.md).
Colours are wool as it comes off the sheep (cream, fawn, brown, grey) except where noted as dyed: madder red, woad blue,
and 'purple' made the cheap way (madder over woad), for the few better-off people.
"""

# Undyed wool and linen, sRGB.
CREAM = (206, 192, 160)
OATMEAL = (184, 166, 132)
FAWN = (160, 132, 96)
BROWN = (104, 80, 58)
DARK = (70, 56, 44)
GREY = (138, 130, 118)
LINEN = (214, 206, 184)
# Dyed, dull as wool dyes were.
MADDER = (132, 58, 44)
WOAD = (60, 74, 98)
PURPLE = (84, 48, 62)
OCHRE = (168, 128, 70)

BODY = {'m': 'Sports_Male_01', 'f': 'Sports_Female_01', 'c': 'Male_Child_02'}

FIGURES = {
    # id: head (Rocketbox avatar), sex, age, height (m), skin (target cheek colour), hair colour, beard, tunic, clavi, mantle, notes
    'man1': dict(head='Male_Adult_07', sex='m', age=35, height=1.67, skin=(166, 120, 90), hair=(30, 24, 20), beard=(30, 24, 20), tunic=CREAM, clavi=BROWN, mantle=FAWN,
                 text='man about 35, black hair and full short beard, cream tunic, fawn mantle'),
    'man2': dict(head='Gardener_Male_01', sex='m', age=55, height=1.63, skin=(168, 122, 92), beard='own', tunic=OATMEAL, clavi=DARK, mantle=BROWN,
                 text='man about 55, grey hair and grey short beard, weathered, oatmeal tunic, brown mantle'),
    'man3': dict(head='Male_Adult_05', sex='m', age=50, height=1.70, skin=(172, 126, 96), beard='own', tunic=LINEN, clavi=PURPLE, mantle=WOAD,
                 text='man about 50, greying beard, better-off: linen tunic, woad-blue mantle'),
    'man4': dict(head='Male_Adult_02', sex='m', age=25, height=1.68, skin=(170, 124, 92), beard=(40, 30, 24), tunic=CREAM, clavi=WOAD, mantle=OATMEAL,
                 text='man about 25, dark hair, short dark beard, cream tunic with blue stripes, oatmeal mantle'),
    'man5': dict(head='Male_Adult_20', sex='m', age=30, height=1.64, skin=(160, 114, 84), beard=(34, 26, 22), tunic=FAWN, clavi=DARK, mantle=GREY,
                 text='man about 30, short beard, fawn work tunic, grey mantle'),
    'man6': dict(head='Male_Adult_13', sex='m', age=50, height=1.62, skin=(166, 120, 90), beard=(92, 84, 76), tunic=OATMEAL, clavi=MADDER, mantle=DARK,
                 text='man about 50, balding, grizzled beard, oatmeal tunic, dark brown mantle'),
    'man7': dict(head='Sports_Male_01', sex='m', age=28, height=1.71, skin=(164, 118, 86), beard=(38, 28, 22), tunic=CREAM, clavi=MADDER, mantle=MADDER,
                 text='man about 28, short dark beard, better-off: madder-red mantle'),
    'man8': dict(head='Male_Adult_03', sex='m', age=65, height=1.60, skin=(176, 132, 104), beard=(200, 196, 188), tunic=LINEN, clavi=PURPLE, mantle=PURPLE,
                 text='man about 65, white hair and beard, wealthy: linen tunic, purple-dyed mantle (Joseph of Arimathea)'),
    'woman1': dict(head='Female_Adult_14', sex='f', age=45, height=1.52, skin=(166, 118, 88), hair=(34, 26, 20), haircap=True, tunic=BROWN, clavi=DARK, mantle=DARK,
                   text='woman about 45, brown tunic to the ankle, dark mantle over the head'),
    'woman2': dict(head='Female_Adult_10', sex='f', age=30, height=1.50, skin=None, hair=(30, 22, 18), haircap=True, tunic=WOAD, clavi=DARK, mantle=CREAM,
                   text='woman about 30, better-off: woad-blue tunic, cream mantle over the head'),
    'woman3': dict(head='Female_Adult_05', sex='f', age=32, height=1.49, skin=(168, 120, 90), hair=(30, 22, 18), haircap=True, tunic=CREAM, clavi=BROWN, mantle=OCHRE,
                   text='woman about 32, cream tunic, ochre mantle over the head'),
    'woman4': dict(head='Female_Adult_11', sex='f', age=20, height=1.54, skin=(172, 126, 96), hair=(28, 20, 16), haircap=True, tunic=OATMEAL, clavi=MADDER, mantle=FAWN,
                   text='young woman about 20, oatmeal tunic, fawn mantle over the head'),
    'boy': dict(head='Male_Child_01', sex='c', age=8, height=1.22, skin=(170, 124, 94), hair=(34, 24, 18), tunic=CREAM, clavi=BROWN, mantle=None,
                text='boy about 8, knee-length cream tunic, no mantle'),
    'girl': dict(head='Female_Child_01', sex='c', age=9, height=1.27, skin=(170, 124, 94), hair=(36, 26, 20), fair=True, tunic=OATMEAL, clavi=MADDER, mantle=None,
                 text='girl about 9, hair uncovered, long oatmeal tunic'),
    'jesus': dict(head='Male_Adult_19', sex='m', age=33, height=1.66, skin=(164, 118, 88), hair=(38, 28, 20), haircap=True, beard='own', tunic=CREAM, clavi=None,
                  mantle=OATMEAL, hood=True,
                  text='Jesus: dark hair and beard, seamless undyed tunic, undyed mantle with tassels drawn over the head and forward'),
}


def scale_k(spec):
    """Rocketbox skeleton height over the figure's real height: cut sizes in real metres times this."""
    return {'m': 1.80, 'f': 1.73, 'c': 1.43}[spec['sex']] / spec['height']


def cut(spec):
    """Garment sizes (real metres) and heights (Rocketbox scale) by sex and age."""
    sex = spec['sex']
    if sex == 'm':
        return dict(tunic=dict(hem=0.43, half_width=0.52, blouse=0.05), mantle=dict(length=2.6, depth=1.05, hem=0.40))
    if sex == 'f':
        return dict(tunic=dict(hem=0.07, half_width=0.55, blouse=0.03, armhole=0.24), mantle=dict(length=2.5, depth=1.25))
    girl = spec['head'].startswith('Female')
    return dict(tunic=dict(hem=0.08 if girl else 0.26, half_width=0.40, blouse=0.03, armhole=0.18, neck=0.11), mantle=None)
