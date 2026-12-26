"""Original exteriors of the missiles in the lessons, recognition-level outline and paint only.
blender --background --threads 2 --python create_missiles.py -- --out REVIEW [--only r77 aim9x ...]

Every member of a family has its own outline: what tells it from its sisters in a photograph is drawn, not named.
Lengths and body diameters are those of src/data/missiles.ts. Frame and helpers: ../weaponkit.py
(x right, y metres aft of the nose, z up).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weaponkit import BLACK, BROWN, YELLOW, Weapon, dome, ogive, output_folder  # noqa: E402

WHITE, GREY, LIGHT = (.62, .625, .60), (.36, .39, .41), (.47, .50, .51)
CREAM, METAL, SLATE = (.60, .55, .42), (.20, .20, .195), (.115, .12, .125)
DS = 'https://designation-systems.net/dusrm/'
CO = 'https://commons.wikimedia.org/wiki/File:'


def src(*pairs):
    return [{'url': u, 'use': f'{use}; outside view only, no image or mesh included'} for u, use in pairs]


def r27(w, short=False, extended=False):
    """Alamo family. R / ER carry a long pointed nose, T / ET a blunt one with a glass front; the E models are longer
    behind the big middle fins and step up to a thicker tail section."""
    s = -.30 if short else 0
    r, rear = .115, .13 if extended else .115
    if short:
        nose = [*dome(.085, .083, 4), (.19, .100), (.36, r)]
        bands = [(0, .085, None, 'glass'), (.0855, .115, METAL)]
    else:
        nose = ogive(.62, r, .006, 8)
        bands = [(0, .52, CREAM), (.52, .535, SLATE)]
    step = [(1.88 + s, r), (1.95 + s, rear)] if extended else []
    aft = w.length
    w.body([*nose, *step, (aft - .03, rear), (aft, rear * .93)], bands=bands,
           joints=[.66 + s, 1.27 + s, 1.84 + s, aft - 1.02])
    w.fins('Forward fin', [(.09, .69 + s, 1.12 + s), (.175, .80 + s, 1.10 + s), (.19, .83 + s, 1.09 + s)], thick=.010)
    # The middle fins are narrow where they meet the body and broad at the end, with a white front strip on dark metal.
    fin = [(.09, 1.675 + s, 1.80 + s), (.445, 1.605 + s, 1.935 + s), (.486, 1.76 + s, 1.96 + s)]
    w.fins('Middle fin', fin, thick=.017, colour=SLATE if not short else None, tip=.5)
    if not short:
        w.fins('Middle fin edge', [(.12, 1.664 + s, 1.70 + s), (.446, 1.602 + s, 1.655 + s)], thick=.0135, tip=.62)
    for a in (45, 135, 225, 315):
        w.patch('Side panel', 1.32 + s, 1.65 + s, a + 27, a + 63, SLATE)
    w.fins('Tail fin', [(rear * .8, aft - 1.10, aft - .06), (.245, aft - .90, aft - .035), (.375, aft - .34, aft - .012), (.385, aft - .30, aft)],
           thick=.013, colour=METAL if extended or not short else None, most=.09)
    for y in (2.05 + s, aft - 1.18):
        w.hanger(y, .10, .035, .020, colour=SLATE)
    w.stencil(.86 + s, rows=((.12,), (.05, .07), (.09,)))
    w.stencil(aft - 1.30, rows=((.14,), (.05, .04), (.08,)))


def r77(w):
    r = .095
    w.body([*ogive(.60, r, .004, 8, full=.80), (3.55, r), (3.6, r * .95)], bands=[(0, .50, CREAM), (1.30, 1.34, SLATE)], joints=(.57, 1.51, 3.13))
    w.fins('Long wing', [(.08, 2.00, 2.76), (.22, 2.065, 2.70)], thick=.010)
    w.lattice('Lattice fin', 3.405, .040, .115, .37, .070, rungs=5, rails=2, colour=(.075, .075, .078))
    w.fairing('Cable cover', 1.40, 3.52, 180, .018, .016, ramp=.05)
    w.hanger(1.72, .15, .022, .018, colour=SLATE)
    for y in (1.96, 3.09):
        w.hanger(y, .06, .022, .018, colour=SLATE)
    w.stencil(2.20, (90, 270), rows=((.20,), (.08, .05)))


def r73(w):
    r = .085
    w.body([*dome(.050, .040, 4), (.060, .046), (.12, .067), (.20, .079), (.30, r), (2.79, r), (2.80, r * .93), (2.9, r * .70)],
           bands=[(0, .050, None, 'glass'), (.050, .060, METAL), *((y, y + .05, BLACK) for y in (1.60, 1.72, 1.84)), (2.80, 2.9, None, 'metal')],
           joints=(.24, 1.34), end=(.66, .05))
    w.fins('Front strake', [(.045, .165, .315), (.104, .185, .315), (.112, .20, .312)], thick=.008)
    w.fins('Forward fin', [(.06, .335, .50), (.195, .475, .515)], thick=.009)
    w.fins('Wing', [(.07, 2.01, 2.645), (.255, 2.11, 2.645)], thick=.010)
    w.fins('Wing tab', [(.07, 2.65, 2.735), (.255, 2.65, 2.735)], thick=.007)
    for a in (45, 135, 225, 315):
        w.bar('Vane', .125, .145, .05, .098, 0, .003, a, 'metal', wide=.007)
    for y, long in ((.86, .06), (1.36, .07), (2.10, .07)):
        w.hanger(y, long, .024, .020, colour=SLATE)
    w.stencil(1.04, rows=((.12,), (.10,)), tall=.013)


def r60(w):
    r = .06
    w.body([*dome(.034, .028, 4), (.07, .042), (.145, .056), (.22, r), (2.02, r), (2.095, r * .90)],
           bands=[(0, .034, None, 'glass'), (.034, .048, METAL), (1.10, 1.14, BLACK)], joints=(.36, .52, .96, 1.32), end=(.7, .05), seg=20)
    w.fins('Front strake', [(.04, .105, .255), (.105, .12, .245), (.112, .135, .235)], thick=.006)
    w.fins('Forward fin', [(.045, .40, .527), (.148, .475, .527)], thick=.007)
    w.fins('Wing', [(.045, 1.32, 2.09), (.195, 1.85, 2.09)], thick=.009, bevel=(.10, .06))
    for a in (45, 135, 225, 315):
        w.bar('Tip block', 2.04, 2.092, .150, .200, 0, .007, a, 'metal', SLATE, slope=.004, back=0, wide=.006)
    w.fairing('Cable cover', 1.20, 1.98, 180, .012, .009, ramp=.05)
    for y in (.80, 1.72, 1.98):
        w.hanger(y, .07, .020, .014, colour=SLATE)
    w.stencil(.60, rows=((.16,), (.08, .05)))


def amraam(w, clipped):
    """B: pointed, wide wings and big tail fins. C: the same missile with all eight cut short to one line."""
    r = .089
    w.body([*ogive(.475, r, .004, 8), (3.62, r), (3.66, r * .96)],
           bands=[(0, .465, LIGHT), (1.617, 1.662, YELLOW), (2.18, 2.222, BROWN), (3.06, 3.10, BROWN)], joints=(.468, .89, 1.37, 1.75, 3.31), end=(.72, .06))
    half, tail = (.2235, .2235) if clipped else (.2665, .3175)
    lead = 1.69 + (half - .08) * (1.955 - 1.69) / (.2235 - .08)
    w.fins('Wing', [(.075, 1.68, 2.008), (half, lead if clipped else 1.985, 2.008)], thick=.011, tip=.5)
    end = 3.45 if clipped else 3.52
    w.fins('Tail fin', [(.075, 3.33, 3.655), (.125, 3.36 if clipped else 3.37, 3.655), (tail, end, 3.655)], thick=.012)
    w.fairing('Cable cover', 1.40, 3.60, 180, .016, .012, ramp=.05)
    w.hanger(1.90, .08, .020, .020)
    w.hanger(2.36, .07, .026, .020)
    w.hanger(3.20, .11, .022, .020)
    w.stencil(2.55, rows=((.15,), (.07, .05), (.10,)))
    w.stencil(.62, rows=((.18,), (.05, .06)), tall=.010)
    w.stencil(1.40, rows=((.07,), (.10,)), tall=.010)


def aim7(w):
    r = .1015
    w.body([*ogive(.46, r, .008, 7), (3.44, r), (3.60, r * .93), (3.66, r * .90)],
           bands=[(0, .33, LIGHT), (1.36, 1.40, YELLOW), (2.50, 2.55, BROWN)], joints=(.335, .92, 1.50, 2.06, 2.80))
    w.fins('Wing', [(.08, 1.55, 2.02), (.48, 1.965, 2.035), (.51, 2.00, 2.035)], thick=.021, tip=.35, most=.13)
    w.fins('Tail fin', [(.08, 3.14, 3.62), (.385, 3.545, 3.655), (.405, 3.575, 3.655)], thick=.014, most=.10)
    for a in (90, 180, 270):
        w.patch('Long dark strip', .56, 1.26, a - 6, a + 6, SLATE)
    w.fairing('Cable cover', .78, 1.50, 0, .030, .016)
    for y in (2.42, 3.02):
        w.hanger(y, .07, .024, .020)
    w.stencil(2.12, rows=((.18,), (.07, .05), (.10,)))


def aim9m(w):
    r = .0635
    dark = (.060, .064, .066)
    w.body([*dome(.050, .036, 4), (.058, .042), (.34, r), (2.80, r), (2.87, r * .96)],
           bands=[(0, .050, None, 'glass'), (.050, .066, None, 'metal'), (.066, .60, dark), (.86, .90, YELLOW), (1.02, 1.05, BROWN)],
           joints=(.34, .60, .80, .98, 1.82), end=(.74, .06), seg=20)
    w.fins('Forward fin', [(.05, .335, .592), (.19, .535, .607), (.28, .605, .612)], thick=.009, colour=dark, tip=.4)
    w.fins('Wing', [(.05, 2.30, 2.865), (.315, 2.474, 2.865)], thick=.0075, tip=.8, bevel=(.12, .12))
    for a in (45, 135, 225, 315):
        w.bar('Tip wheel housing', 2.735, 2.858, .262, .3165, 0, .009, a, 'metal', slope=.012, back=0, wide=.007)
    for y in (.80, 1.66, 2.56):
        w.hanger(y, .055, .020, .016, colour=METAL)
    w.stencil(1.20, rows=((.18,), (.07, .05)), tall=.011)


def aim9x(w):
    r = .0635
    w.body([*dome(.045, .034, 4), (.115, r * .94), (.16, r), (2.82, r), (3.02, r * .95)],
           bands=[(0, .045, None, 'glass'), (.045, .50, (.24, .245, .245)), (.50, .60, None, 'metal'), (.74, .79, YELLOW), (2.06, 2.10, BROWN)],
           joints=(.118, .60, .72, 1.04, 1.82, 2.40), end=(.70, .06), seg=20)
    w.fins('Forward fin', [(.05, .255, .474), (.1765, .464, .476)], thick=.010, colour=(.24, .245, .245))
    w.fins('Tail fin', [(.05, 2.73, 2.945), (.2225, 2.862, 2.95)], thick=.010, colour=GREY)
    for a in (45, 135, 225, 315):
        w.fairing('Tail fairing', 2.60, 3.00, a, .020, .012, ramp=.08, back=.03)
    w.fairing('Cable cover', .48, 2.72, 180, .024, .020, ramp=.16)
    for y in (.72, 1.60, 2.32):
        w.hanger(y, .075, .024, .016)
    w.stencil(1.20, rows=((.24,), (.08, .05)), tall=.014)


def aim54(w, newer):
    """A: white all over. C: grey body behind a white nose, with small antenna plates round its waist."""
    r = .19
    w.body([*ogive(.98, r, .008, 8), (3.88, r), (3.96, r * .97)], seg=26,
           bands=[(0, .885, (.62, .61, .56)), (.885, .90, SLATE), (1.50, 1.56, YELLOW), (1.86, 1.92, YELLOW if newer else BROWN), (2.42, 2.47, BROWN)],
           joints=(1.30, 3.34), end=(.70, .07))
    w.fins('Long wing', [(.17, 1.99, 3.39), (.4625, 3.33, 3.42)], thick=.018, tip=.5)
    w.fins('Tail fin', [(.17, 3.57, 3.90), (.4625, 3.60, 3.925)], thick=.015)
    for y in (1.42, 3.20):
        w.hanger(y, .20 if y < 2 else .10, .030, .034)
    for a in (90, 270):
        w.stencil(.98, (a,), rows=((.30,), (.34,), (.10, .12)), tall=.026)
        w.stencil(1.98, (a,), rows=((.14,), (.10, .07), (.16,)), tall=.018)
        w.stencil(2.60, (a,), rows=((.18,), (.12, .10), (.08,)), tall=.018)
    if newer:
        for a in (22, 68, 112, 158, 202, 248, 292, 338):
            w.patch('Antenna plate', 1.64, 1.76, a - 6, a + 6, (.62, .61, .56))


def sd10(w):
    """White front half, blue-grey rear half, pointed delta wings and swept-back tail fins."""
    r = .1015
    grey = (.36, .42, .47)
    w.body([*ogive(.62, r, .005, 8, full=.9), (3.86, r), (3.9, r * .95)], bands=[(0, .012, METAL), (1.75, 3.9, grey)], joints=(.52, 1.12, 2.62, 3.44), end=(.72, .06))
    w.fins('Wing', [(.085, 2.04, 2.42), (.31, 2.375, 2.425), (.335, 2.41, 2.428)], thick=.013, colour=grey)
    w.fins('Tail fin', [(.085, 3.51, 3.745), (.12, 3.52, 3.80), (.335, 3.79, 3.895)], thick=.013, colour=grey)
    w.fairing('Cable cover', 1.80, 3.80, 180, .018, .014, ramp=.05, colour=grey)
    for y in (1.98, 2.70, 3.36):
        w.hanger(y, .08, .024, .020)
    w.stencil(1.20, rows=((.30,),), tall=.020)
    w.stencil(2.85, rows=((.16,), (.07, .05)))


def pl5(w):
    """All white, with sharply swept triangles in front and large clipped wings behind; no wheels on the wing tips."""
    r = .0635
    w.body([*dome(.048, .036, 4), (.058, .042), (.29, r), (2.82, r), (2.89, r * .95)],
           bands=[(0, .048, None, 'glass'), (.048, .066, None, 'metal')], joints=(.30, .52, 1.10, 1.96), end=(.74, .06), seg=20)
    w.fins('Forward fin', [(.05, .285, .47), (.25, .545, .575), (.27, .568, .584)], thick=.010)
    w.fins('Wing', [(.05, 2.23, 2.83), (.309, 2.54, 2.885)], thick=.009, bevel=(.12, .12))
    for a in (45, 135, 225, 315):
        w.bar('Wing foot', 2.34, 2.80, .055, .074, 0, .012, a, slope=.02)
    for y in (.80, 1.66, 2.10):
        w.hanger(y, .055, .020, .016, colour=METAL)
    w.stencil(1.20, rows=((.20,), (.08, .05)), tall=.012)


def s530(w):
    """Long narrow wings of even width that end well ahead of four square tail fins, and a ridge along each side."""
    r = .1315
    w.body([*ogive(.84, r, .006, 8, full=.92), (3.74, r), (3.8, r * .90)], bands=[(0, .70, CREAM), (1.42, 1.47, YELLOW)], joints=(1.08, 1.70, 3.30), end=(.7, .07))
    w.fins('Long wing', [(.11, 1.70, 3.21), (.20, 1.755, 3.21), (.27, 1.83, 3.21), (.315, 1.94, 3.21)], thick=.014)
    w.fins('Tail fin', [(.11, 3.40, 3.745), (.41, 3.405, 3.70), (.45, 3.44, 3.67)], thick=.018)
    for a in (0, 90, 180, 270):
        w.fairing('Side ridge', 1.00, 3.36, a, .026, .014, ramp=.05)
    for y in (1.62, 2.75):
        w.hanger(y, .10, .038, .024)
    w.stencil(1.13, (45, 135, 225, 315), rows=((.20,), (.08, .06)), tall=.014)


def magic2(w):
    r = .0785
    w.body([*dome(.080, .066, 4), (.13, r * .93), (.19, r), (2.68, r), (2.75, r * .92)],
           bands=[(0, .080, None, 'glass'), (.080, .10, None, 'metal'), (.98, 1.02, YELLOW), (1.40, 1.44, BROWN)], joints=(.20, .66, .94, 1.36), end=(.72, .06))
    w.fins('Fixed front fin', [(.06, .27, .44), (.165, .35, .44)], thick=.009)
    w.fins('Moving front fin', [(.06, .47, .60), (.13, .52, .665), (.215, .605, .70)], thick=.011)
    w.fins('Wing', [(.06, 1.99, 2.67), (.33, 2.25, 2.70)], thick=.012)
    for y in (.82, 1.70):
        w.hanger(y, .09, .026, .020)
    w.stencil(1.06, rows=((.20,), (.08, .05)), tall=.014)


R27 = src((CO + 'AA-10-Alamo.png', 'outline of all twelve fins'), (CO + 'Р-27Р_-_МАКС-2009_01.jpg', 'paint, panels and proportions'),
          ('https://www.ausairpower.net/APA-Rus-BVR-AAM.html', 'R-27ER and R-27ET photographs: longer, thicker rear body'))
AMRAAM = src((CO + 'AIM-120C5.svg', 'side drawing: outline, bands, hangers'), (DS + 'm-120.html', 'overall sizes of A/B and C, photographs'))
SIDEWINDER = src((DS + 'm-9.html', 'side silhouettes of the whole family, overall sizes, photographs'), (CO + 'AIM-9_Sidewinder_profile_view_drawing_(right).jpg', 'shape and paint of the M'))
PHOENIX = src((DS + 'm-54.html', 'photographs of A and C, overall sizes'), (CO + 'AIM-54_PHOENIX_Sideview.png', 'side drawing: outline'), (CO + 'Point_Mugu_Missile_Park_Phoenix.jpg', 'wings and bands'))
MODELS = {
    'r27r': ('R-27R', 4.0, WHITE, r27, R27, ()),
    'r27er': ('R-27ER', 4.78, WHITE, lambda w: r27(w, extended=True), R27, ()),
    'r27t': ('R-27T', 3.7, WHITE, lambda w: r27(w, short=True), R27, ()),
    'r27et': ('R-27ET', 4.5, WHITE, lambda w: r27(w, short=True, extended=True), R27, ()),
    'r77': ('R-77', 3.6, WHITE, r77, src((CO + 'RVV-AE_profile_view_drawing.svg', 'side drawing: outline'), (CO + 'Vympel-R-77-maks2009.jpg', 'paint and lattice fins')), ()),
    'r73': ('R-73', 2.9, WHITE, r73, src((CO + 'AA-11_Archer_missile.PNG', 'side and front outline'), (CO + 'R-73_HuAF.jpg', 'paint and bands')), ()),
    'r60': ('R-60', 2.095, WHITE, r60, src((CO + 'AA-8_Aphid_profile_view_drawing.png', 'side drawing: outline')), ()),
    'aim120b': ('AIM-120B AMRAAM', 3.66, GREY, lambda w: amraam(w, False), AMRAAM, ()),
    'aim120c': ('AIM-120C AMRAAM', 3.66, GREY, lambda w: amraam(w, True), AMRAAM, ()),
    'aim7m': ('AIM-7M Sparrow', 3.66, GREY, aim7, src((DS + 'm-7.html', 'overall sizes, photographs'), (CO + 'AIM_7_HAFB_Museum.jpg', 'wings and tail fins')), ()),
    'aim9m': ('AIM-9M Sidewinder', 2.87, GREY, aim9m, SIDEWINDER, ()),
    'aim9x': ('AIM-9X Sidewinder', 3.02, GREY, aim9x, SIDEWINDER, ()),
    'aim54a': ('AIM-54A Phoenix', 3.96, WHITE, lambda w: aim54(w, False), PHOENIX, ()),
    'aim54c': ('AIM-54C Phoenix', 3.96, GREY, lambda w: aim54(w, True), PHOENIX, ()),
    'sd10': ('SD-10', 3.9, WHITE, sd10, src((CO + 'JF17-10-113-1736.jpg', 'side view of the SD-10A beside a JF-17: outline and paint')), ()),
    'pl5e': ('PL-5EII', 2.89, WHITE, pl5, src((CO + 'JF17-10-113-1736.jpg', 'side view of a PL-5E on a JF-17: outline and paint'), (CO + 'Misil_aire-aire_de_corto_alcance_(SRAAM)_PiLi-5_(PL-5)_-_(inertes_para_entrenamiento).jpg', 'fins and wings of the PL-5E')), ('Drawn from PL-5E photographs; outside differences of the EII are not verified.',)),
    's530d': ('Super 530D', 3.8, LIGHT, s530, src((CO + 'Super_530-plan.png', 'side outline of the shorter 530F, its rear two thirds'), (CO + 'Magic_II_and_Super_530D.jpg', '530D nose and paint')), ()),
    'magic2': ('R.550 Magic 2', 2.75, WHITE, magic2, src((CO + 'Magic_II_and_Super_530D.jpg', 'outline and paint'), (CO + 'Matra_Magic_II_-_Aeroscopia.jpg', 'fins and paint')), ()),
}

if __name__ == '__main__':
    folder, only = output_folder(MODELS)
    for key in only:
        name, length, paint, build, references, caveats = MODELS[key]
        weapon = Weapon(key, name, length, paint, references, caveats)
        build(weapon)
        weapon.finish(folder / key, 'missiles/create_missiles.py')
