"""Rolled markings, panel relief, edge wear and tail staining for the store family."""
import json
import sys
from pathlib import Path
import numpy as np
from paint import Canvas, hexc, save_model, smooth
from markings import stencil
from stains import materials, weather
from miniature import miniature

WHITE, IVORY, GREY, STEEL = '#d7d8d4', '#e5e0cf', '#b6bdc2', '#797878'
BLACK, GRAPHITE, YELLOW, BROWN = '#25272b', '#515256', '#e1ac28', '#89442a'
OLIVE, GOLD, RED = '#686746', '#ebc355', '#a13725'
WORDS = {
    'en': ('NO STEP','HANDLE WITH CARE','CAUTION','NO LIFT'),
    'ru': ('НЕ ВСТАВАТЬ','ОСТОРОЖНО','ВНИМАНИЕ','НЕ БРАТЬ'),
    'fr': ('NE PAS MARCHER','FRAGILE','ATTENTION','NE PAS LEVER'),
    'zh': ('禁止踩踏','小心轻放','注意','禁止吊装'),
}


class Paint(Canvas):
    def __init__(self):
        self.key, work, self.out, size = sys.argv[1:]
        super().__init__(work,int(size))
        self.plan = json.loads(Path(work,'outline.json').read_text())
        self.L = float(self.d['length'])
        self.x,self.y,self.z = self.P.T
        self.rad = np.hypot(self.x,self.z)
        self.R = max(r for y,r in self.plan['profile'])
        self.body = self.on('Body')
        self.edges = np.zeros(self.n,'f4')

    def coat(self, base, blade=None):
        self.col[:] = hexc(base)
        self.rough[:] = .46
        materials(self)
        self.fill(self.on(mat='blade'),blade or base)
        self.fill(self.on(mat='ivory'),IVORY)
        self.fill(self.on('Rim',mat='metal'),'#625a51',.36,.74)
        for name,outline,thick,angles in self.plan['fins']:
            idx = self.on(name)
            r = self.rad[idx]
            span,fore,aft = np.array(outline,'f4').T
            edge = np.minimum(self.y[idx]-np.interp(r,span,fore),np.interp(r,span,aft)-self.y[idx])
            self.edges[idx] = 1-smooth(0,thick,np.minimum(edge,span[-1]-r))
            self.col[idx] *= (1-.12*smooth(.07,.0,r-span[0]))[:,None]
            self.metal[idx] = .24

    def fill(self, mask, colour, rough=None, metal=None):
        self.col[mask] = hexc(colour)
        if rough is not None: self.rough[mask] = rough
        if metal is not None: self.metal[mask] = metal

    def bands(self,*bands):
        for start,end,colour in bands:
            mask = self.body & (self.y>=start) & (self.y<end)
            if colour==STEEL: self.fill(mask,colour,.33,.66)
            else: self.fill(mask,colour)

    def seams(self,*stations):
        for k,y in enumerate(stations):
            self.frame(self.body,y,rivets=self.R*.31 if k%3!=1 else 0,offset=max(.008,self.R*.09),
                       centre_z=0,depth=.72,tint=.55)

    def glass(self, end, tint='#314447'):
        mask = self.body & (self.y<=end)
        self.fill(mask,tint,.10,.46)
        self.col[mask] *= (.52+.55*smooth(0,end,self.y[mask]))[:,None]
        self.bands((end,end+self.R*.11,STEEL),(end+self.R*.11,end+self.R*.15,BLACK))

    def print(self, title, station, *, lang='en', ink=BLACK, height=None, marks=(), plates=(), lift=0):
        original = self.P
        r = self.R
        h = height or .31*r
        words = WORDS[lang]
        for side in (-1,1):
            self.P = np.stack([-side*self.y,r*np.arctan2(self.z,side*self.x),self.x],1)
            region = self.body & (side*self.x>0)
            def label(y,z,s,height,colour,width=None):
                font = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc' if lang=='zh' and not s.isascii() else None
                stencil(self,region,(0,1),(-side*y,z),s,height,hexc(colour),width=width,font_path=font,alpha=.97)
            label(station,lift+.28*h,title,h,ink)
            label(station,lift-.60*h,words[1],.51*h,ink,3.95*h)
            for y,k in marks:
                label(y,lift+.20*h,words[k],.68*h,ink,3.4*h)
                # Short datum bars and the small broken line beneath the legend.
                u,v,_ = self.P.T
                t = (u+side*y)/h
                self.fill(region & (abs(v-lift+.43*h)<.073*h) & (abs(t)<1.6) & (abs(t-.32)>.15),ink)
            for i,y in enumerate(plates):
                u = -side*y
                w = r*(.44 if i%2 else .63)
                self.panel(region,(0,1),u-w,-.37*r,u+w,.37*r,r=.104*r,screws=.37*r,tone=-.09)
                for j in range(3):
                    z = (.13-.13*j)*r
                    self.seg(region,(0,1),[(u-w*.55,z),(u+w*(.55 if j<2 else .18),z)],width=.003,depth=.58)
        self.P = original

    def export(self, soot=True, labels=()):
        if soot:
            k = smooth(self.L-.85*self.R,self.L,self.y)
            self.col *= (1-.38*k)[:,None]
        weather(self, max(.16,self.R*3.4), .68, edges=self.edges)
        stem = f'{self.out}/{self.key}'
        mesh = miniature(self,self.plan)
        heights = self.save(stem,q=91,qh=86,qo=81)
        save_model(stem+'.glb',mesh,heights,length=self.L,labels=labels)
