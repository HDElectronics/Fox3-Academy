"""A seamless aerial mosaic. All distances in working pixels (one pixel = 64 m).

The 197 km square is both a distant painting and a guide for the fine fields.
Heights here are just a way to paint ridges, never terrain data.
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

out = Path(__file__).resolve().parents[3] / 'src/assets/ground'
rng = np.random.default_rng(702)
cv2.setNumThreads(2)
n = 3072
y, x = np.indices((n, n), np.float32)


def sample(a, u, v):
    return cv2.remap(a, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def noise(cells, gain=.5, layers=1):
    a = np.zeros_like(x)
    for i in range(layers):
        size = cells << i
        lattice = rng.standard_normal((size, size), dtype=np.float32)
        a += gain ** i * cv2.remap(lattice, x * (size/n), y * (size/n), cv2.INTER_CUBIC,
                                   borderMode=cv2.BORDER_WRAP)
    return a


def ramp(t):
    s = np.clip(t, 0, 1)
    return s * s * (3 - 2*s)


def blend(image, colour, weight):
    image += (colour - image) * weight[:, :, None]


# Displace the survey grid by broad folds. A second, finer distortion lets
# river bends cut across the straight parcels, without buckling their edges.
u, v = (a + 24 * noise(7, .32, 4) for a in (x, y))
wet = noise(6, .55, 6)
hills = noise(8, .53, 5)
grain = noise(53, .73, 6)
# Winding drainage belts with dark banks, meadows and inset channels.
stream = sample(noise(6, .34, 4), u + noise(28, .39, 5)*15, v + noise(26, .39, 5)*16)
bank = np.abs(stream)
# Bound channel width even where the floodplain is very broad.
waterline = (stream > 0) != (np.roll(stream, 1, 0) > 0)
waterline |= (stream > 0) != (np.roll(stream, 1, 1) > 0)
channel = cv2.distanceTransform(np.pad(np.uint8(~waterline), 8, mode='wrap'), cv2.DIST_L2, 5)[8:-8, 8:-8]
del stream, waterline
valley = ramp(1.2 - 5*bank + grain*.07)
wet += 1.4*valley
upland = ramp((hills - .14 - valley*1.7 + grain*.09)*1.18)

# Each parish farms in its own direction. The grain of the plots changes
# from long thin strips near water to much bigger lots on the dry plains.
def parcels():
    sites = rng.uniform(0, n, size=(1150, 2))
    tree = cKDTree(sites, boxsize=n)
    index = np.empty_like(x, np.int32)
    for i in range(0, n, 96):
        s = slice(i, i+96)
        index[s] = tree.query(np.stack((u[s], v[s]), axis=2) % n)[1]
    row, col = np.int32(sites.T)
    size = np.clip(10 - 4.3*wet[col, row] + rng.normal(0, 2, len(sites)), 3.5, 20)
    angle = rng.uniform(-1.2, 1.2, len(sites))
    c, s = np.cos(angle), np.sin(angle)
    a = ((u-np.float32(row)[index]+n/2) % n - n/2)
    b = ((v-np.float32(col)[index]+n/2) % n - n/2)
    across = (a*np.float32(c)[index] + b*np.float32(s)[index]) / np.float32(size)[index]
    along = (b*np.float32(c)[index] - a*np.float32(s)[index]) / np.float32(size*.59)[index]
    strips = rng.uniform(.78, 1.24, 512).astype('f')[np.int32(np.floor(along)) % 512]
    across = across*strips + strips*12
    # Index a random paint and a row of darker field margins.
    cell = np.int32(np.floor(across)) + np.int32(np.floor(along))*127 + index*1789
    colours = rng.normal(0, 1, (65536, 2)).astype('f')[cell % 65536]
    edge = np.maximum(ramp(1 - (along % 1)*7), ramp(1 - (across % 1)*12))
    return colours, edge


crop, margin = parcels()
# Warm stubble, tilled earth, green crops and pasture from the valley palette.
straw = ramp(.49 - .39*wet + crop[:, :, 0]*.32)
land = np.empty((n, n, 3), np.float32)
land[:] = [86, 104, 62]
blend(land, np.float32([148, 132, 89]), straw)
land += (crop[:, :, 1]*13 - margin*14 + grain*3)[:, :, None]
del crop, margin, straw

# Folded ridgelines. Paint the lit face and the cooler gullies into the map,
# leaving larger bare areas above the tree line and scattered groves below.
ridge = np.abs(sample(noise(18, .51, 6), u, v))
shade = np.clip((np.roll(ridge, 4, 1) + np.roll(ridge, -4, 0) - 2*ridge)*130, -35, 35)
rock = np.float32([137, 124, 96]) + (shade + grain*5 - wet*10)[:, :, None]
blend(land, rock, upland)
stands = noise(20, .64, 7) + .37*wet + .85*upland - 2*ramp(hills-1.1)
forest = ramp((stands + grain*.21 - .81)*3)
woods = np.float32([53, 71, 48]) + (shade*upland*.6 + grain*5 + noise(320, .64, 3)*8)[:, :, None]
blend(land, woods, forest)
del rock, woods, stands, ridge, shade, hills
blend(land, np.float32([71, 99, 57]), ramp(1.1 - bank*19 + .11*grain)*.74)
river = 2.6 - channel + .35*wet
blend(land, np.float32([35, 66, 68]), ramp(river))


def settlements():
    # Villages favour the valleys. Connect neighbouring sites without a
    # regular grid, wrapping the links (and suburbs) at the edges.
    sites = rng.integers(0, n, (1900, 2))
    a, b = sites.T
    sites = sites[(upland[b, a] < .44) & (bank[b, a] > .028) &
                  (rng.random(len(a)) < .57 + .42*valley[b, a])]
    tree = cKDTree(sites, boxsize=n)
    roads = np.zeros_like(x, np.uint8)
    blocks = np.zeros_like(roads)
    offsets = np.array([(i, j) for i in (-n, 0, n) for j in (-n, 0, n)], np.int32)
    for i, centre in enumerate(sites):
        for j in tree.query(centre, k=5)[1][1:]:
            d = (sites[j] - centre + n//2) % n - n//2
            # Omit a through-road if a third village lies between the two.
            if tree.query((centre + d*.5) % n)[0] < .43*np.linalg.norm(d):
                continue
            if j < i and i in tree.query(sites[j], k=5)[1]:
                continue
            points = np.int32(centre + np.linspace(0, 1, 6)[:, None]*d)
            points[1:-1] += rng.integers(-5, 6, (4, 2))
            cv2.polylines(roads, [points + off for off in offsets], False, 255, 1, cv2.LINE_AA)
        radius = 3 + 19*rng.random()**5
        for _ in range(int(4+radius)):
            p = centre + np.int32(rng.normal(0, radius*.57, 2))
            for off in offsets:
                cv2.rectangle(blocks, tuple(p + off), tuple(p + off + np.int32([.45*radius, .64*radius])), 255, -1)
    # Distort roads and village edges together; roofs, trees and streets.
    dx, dy = (a + noise(75, .39, 4)*3 for a in (x, y))
    lanes = sample(roads, dx, dy).astype('f') / 255
    built = sample(blocks, dx, dy).astype('f') / 255
    roofs = np.float32([143, 136, 126]) + (rng.standard_normal(x.shape, dtype=np.float32)*34 + grain*6)[:, :, None]
    blend(land, roofs, built)
    blend(land, np.float32([185, 174, 147]), lanes*.78)
    return lanes, built


def reduce_map(a):
    return cv2.resize(a, (2304, 2304), interpolation=cv2.INTER_AREA)


def blur(a, sigma):
    padded = np.pad(a, 7, mode='wrap')
    return cv2.GaussianBlur(padded, (0, 0), sigma)[7:-7, 7:-7]


lanes, built = settlements()
land = reduce_map(land)
# Separate tree cover from dark pastures, and mark roofs in blue (removed
# in landscape.ts). Keep the chroma differences well above WebP noise.
town = reduce_map(built)
land[:, :, 2] += town*48
land[:, :, 0] -= reduce_map(forest)*(1 - town)*14

# Alpha is data: river below 128, road above. Give each road a smooth
# ridge wider than a texel so its crest survives oblique interpolation.
# Normalise by the local mean so diagonals are as strong as straight runs.
road = reduce_map(lanes)
line = blur(road, .9) / np.maximum(.056, blur(road, 2.1))
crest = np.clip((line - .45)*.6, 0, 1)
# Stop roads at the bank. Their filter support is wider than the road
# itself and would otherwise cut holes through the winding channels.
water = reduce_map(np.clip(river, 0, 1))
coverage = np.where((water < .01) & (crest > .12), crest, -water)
alpha = 128 + np.round(coverage*15)*8
rgba = np.dstack((land, alpha))
Image.fromarray(np.uint8(np.clip(rgba, 0, 255))).save(out / 'districts.webp', quality=74, method=6, exact=True)
