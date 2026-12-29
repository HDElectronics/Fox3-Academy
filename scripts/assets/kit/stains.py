"""Paint finishes common to airframes, vehicles and stores. Colour values here are sRGB."""
import numpy as np
from paint import fbm, smooth, hexc


def materials(c):
    """Default palette for the parts in flying.py and running.py; call after base paint."""
    for mat, color, rough, metal in [
        ('pit', '#24272a', .8, .04), ('suit', '#55553d', .9, 0), ('helmet', '#bab9ac', .39, .04),
        ('strap', '#a7a38a', .8, 0), ('visor', '#171d1f', .15, .43), ('glass', '#514b44', .28, .23),
        ('hub', '#c6c8c5', .41, .21), ('rubber', '#222325', .82, 0), ('chrome', '#c0c5c5', .19, .89),
        ('door', '#a5aeb6', .51, .09), ('steel', '#444248', .44, .71), ('metal', '#918982', .34, .79),
        ('hot', '#332a25', .66, .24), ('fin', '#64676a', .43, .31), ('dark', '#151618', .85, 0),
    ]:
        mask = c.on(mat=mat)
        c.col[mask], c.rough[mask], c.metal[mask] = hexc(color), rough, metal


def weather(c, scale=1, strength=1, seed=7, edges=None):
    """Thin wash in joints, directional streaks, paint variations and scuffed fasteners."""
    patina = c.field(lambda p: fbm(p, 3/scale, 4, seed))
    grain = c.field(lambda p: fbm(p, (np.array([33, 6, 33])/scale), 3, seed+1))
    wash = c.soft(c.line, max(.012*scale, c.texel))
    c.col *= (1 + strength*(.28*(patina-.5) + .19*(grain-.5) - .59*wash))[:,None]
    c.rough += strength*(.23*(grain-.5) + .15*wash)
    c.h += strength*(grain-.5)*min(.0016, c.texel*.45)
    chip = c.wear.copy()
    if edges is not None: chip += edges
    chip = np.clip(chip*smooth(.49,.68,grain)*strength, 0, 1)
    c.col += (hexc('#a7a39d') - c.col)*chip[:,None]
    c.metal += (.84-c.metal)*chip
    c.rough += (.32-c.rough)*chip
    c.col *= (.83+.17*c.ao)[:,None]
