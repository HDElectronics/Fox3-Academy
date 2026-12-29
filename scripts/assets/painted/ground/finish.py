"""Shared field finishes and hand-selected silhouette parts, in drawing coordinates."""
import sys
import json
from pathlib import Path
import numpy as np
from paint import Canvas, fbm, noise, smooth, hexc, text, save_model
from distant import Distant


class FieldPaint(Canvas):
    def __init__(self, base, brown=None, seed=1):
        self.key, self.folder, self.dest, size = sys.argv[1:5]
        super().__init__(self.folder, int(size))
        self.col[:] = hexc(base)
        self.rough[:] = .72
        self.grain = self.field(lambda p: noise(p, 61, seed), 1)
        self.fine = self.field(lambda p: fbm(p, 10, 3, 4), 1)
        self.wash = self.field(lambda p: fbm(p, 2.1, 4, 6))
        self.runs = self.field(lambda p: fbm(p, (17,17,1.1), 3, 11))
        if brown:
            patches = self.field(lambda p: fbm(p,.52,3,seed))
            self.mix(brown, smooth(.528,.548,patches+.041*(self.fine-.5)))
        for tag, colour, rough, metal in [
            ('olive','#52583d',.74,.09), ('steel','#47463e',.51,.48), ('rust','#744527',.84,.09),
            ('rubber','#272627',.91,0), ('pad','#343331',.75,.06), ('dark','#141616',.94,0),
            ('pane','#1c3034',.14,.43), ('lamp','#ccccc0',.2,.53), ('amber','#c67833',.29,.16),
            ('red','#942f1e',.25,.18), ('canvas','#746f51',.96,0), ('linen','#bbb6a0',.78,0),
            ('store','#797e63',.68,.13), ('face','#353e36',.83,.02), ('roof','#565e5a',.64,.29)]:
            m = self.on(mat=tag)
            self.col[m], self.rough[m], self.metal[m] = hexc(colour), rough, metal
        self.col *= np.random.default_rng(seed).uniform(.93,1.065,len(self.names)).astype('f4')[self.part,None]
        self.stamps = []

    def mix(self, colour, alpha):
        self.col += (hexc(colour) - self.col) * alpha[:,None]

    def number(self, name, number, y, z, height=.3):
        self.stamps.append((name, number, y, z, height))

    def weather(self, dust=1):
        x, y, z = self.P.T
        nx, ny, nz = self.N.T
        fine, grain, wash = self.fine, self.grain, self.wash
        skin = self.on(mat='skin') | self.on(mat='olive')
        glass = self.on(mat='pane') | self.on(mat='lamp') | self.on(mat='red') | self.on(mat='amber')
        self.h += (grain-.5)*.00115 + (fine-.5)*.0015
        self.h[glass] = 0
        self.col *= (1 + .23*(wash-.5) + .27*(fine-.5) + .102*(grain-.5))[:,None]
        self.mix('#9d946e', smooth(.55,.98,nz)*skin*(.06+.15*wash))
        # Worn corners, rusty undercoat and rain trails. The recess wash gathers on bolts and steps.
        corners = smooth(.996,.87,np.abs(self.N).max(1)) * self.on('Bin','Door','Cab','Lid','Frame','Hatch','Rib','Cover','Panel','Rim','Arm','Grille','Box','Rack','Foot')
        chips = skin * np.maximum(corners*smooth(.49,.64,fine*.56+grain*.44),
                                   smooth(.694,.767,fine*.42+grain*.38+wash*.2))
        self.mix('#723d24', np.clip(self.soft(chips,.012)*2.2,0,1)*skin)
        self.mix('#878176', chips*.82)
        self.metal = np.maximum(self.metal, chips*.72)
        self.rough -= chips*.17
        self.h -= .001*chips
        self.mix('#62331e', skin*smooth(.58,.74,self.runs)*smooth(.74,.19,abs(nz))*smooth(.28,.63,wash)*.65)
        self.col *= (1-.33*self.soft(np.minimum(self.line,1),.023))[:,None]
        # Shared links, studs and cleats must not inherit the occlusion of just one wheel.
        repeat = self.on('Tread','Track','Stud','Rib wheel')
        self.ao[repeat] = .72
        self.col *= (.73+.27*self.ao)[:,None]
        d = (.63*smooth(1.31,.24,z+.44*(wash-.5))*(.32+fine) + .20*smooth(.6,1,nz)*wash
             + .145*(1-self.ao)*smooth(.3,.63,wash))*dust
        d *= ~(glass | self.on(mat='dark'))
        d[self.on('Tyre','Tread','Track')] *= .46
        self.mix('#ba9d78', d)
        mud = np.maximum(smooth(.78,.13,z+.37*(fine-.5))*smooth(.44,.67,.55*fine+.45*wash),
                         smooth(.66,.76,fine*.6+grain*.4)*smooth(1.53,.59,z)*skin)*dust
        self.mix('#60482f', mud*.85)
        self.h += mud*.005
        self.rough += (.93-self.rough)*np.clip(d+mud,0,1)
        self.metal *= 1-np.clip(d+mud,0,1)
        for name, number, cy, cz, h in self.stamps:
            im, ratio = text(number, 120, spacing=13)
            for s in (-1,1):
                self.stamp(self.on(name) & (s*nx>.52) & (s*x>0), (1,2), (cy,cz), (h*ratio,h),
                           im, hexc('#e3dfc8'), .94, flip=s>0)

    def export(self, quality=(82,72,73)):
        proxy = Distant(self)
        for op, *args in json.loads((Path(self.folder)/'distant.json').read_text()):
            getattr(proxy, op)(*args)
        stem = f'{self.dest}/{self.key}'
        q,qh,qo = quality
        heights = self.save(stem, lo=-.005, hi=.009, q=q, qh=qh, qo=qo)
        save_model(stem+'.glb', proxy.apply(), heights, float(self.d['length']), ground=True)
