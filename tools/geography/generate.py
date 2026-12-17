"""Regenerate the road and terrain from the included regional source samples."""

from pathlib import Path
import numpy as np
import json, struct

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "input"
out = ROOT / "output"
out.mkdir(exist_ok=True)
ref = [13.575, 42.815]
unit = np.array([81787, -111086.0])


def loc(p):
    return (np.array(p) - ref) * unit


def ll(p):
    return p / unit + ref


def chainage(line):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]


w = {
    int(k): v
    for k, v in json.loads((DATA / "ways.json").read_text(encoding="utf-8")).items()
}


def nodes(n):
    return loc(n[1])


def tags(n):
    return n[0]


r = nodes(w[760029263])[::-1]
from scipy.interpolate import CubicHermiteSpline, CubicSpline
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree, Delaunay

from pyproj import Transformer
from shapely import Polygon
from shapely.geometry import LineString

rng = np.random.default_rng(576)


def js(k, o):
    return (
        "export const "
        + k
        + "="
        + json.dumps(o, separators=(",", ":"), ensure_ascii=False)
        + "\n"
    )


# Projected coordinate frames. +x points east, +z south.
tm = Transformer.from_crs(4326, 32632, always_xy=True)


def surface(tile):
    path = ROOT / "full" / f"{tile}85.tif"
    if path.exists():
        from PIL import Image

        return np.array(Image.open(path))
    with np.load(DATA / f"height-{tile}85.npz") as data:
        grid = np.full(tuple(data["shape"]), np.nan, dtype=np.float32)
        grid.ravel()[data["index"]] = data["value"]
        return grid


dsm = [surface(i) for i in [470, 475]]


def tin(q):
    x, y = tm.transform(*ll(q).T)
    result = np.empty(len(q), dtype=np.float32)
    for i, mask in enumerate([y < 4750000, y >= 4750000]):
        rows = (4700045 + i * 50000 + 50000 - y[mask]) / 10
        cols = (x[mask] - 849955) / 10
        result[mask] = map_coordinates(dsm[i], [rows, cols], order=1, mode="nearest")
    if not np.isfinite(result).all():
        raise ValueError(
            "New terrain extends beyond sampled elevations. Install the two full tiles as described in the data guide."
        )
    return result


wc = np.load(DATA / "worldcover.npz")["cover"]


def cover(q):
    x, y = ll(q).T
    return wc[
        np.clip(((45 - y) * 12000 - 23000).astype(int), 0, 5999),
        np.clip(((x - 12) * 12000 - 16000).astype(int), 0, 5999),
    ]


roadIds = (1212956050, 1263647590, 1212955374, 760029263)
full = np.vstack([nodes(w[k])[:0:-1] for k in roadIds[:-1]] + [r])
# Project the start anchor onto the road and advance along the course.
pos = loc([13 + 34 / 60 + 46.6 / 3600, 42 + 49 / 60 + 46.9 / 3600])
dis = chainage(full)
deriv = np.diff(full, axis=0) / np.diff(dis)[:, None]
deriv = np.vstack([deriv[0], (deriv[:-1] + deriv[1:]) * 0.5, deriv[-1]])
spline = CubicHermiteSpline(dis, full, deriv)
fine = gaussian_filter1d(spline(np.arange(0, dis[-1], 0.25)), 12, axis=0)
d = chainage(fine)
d -= d[np.argmin(np.linalg.norm(fine - pos, axis=1))]
m = np.arange(-60, 5211)
line = CubicSpline(d, fine)(m * 0.99714)
ti = tin(line)
base = gaussian_filter1d(ti, 49)
# Smooth the ten-metre surface into a climb, anchoring the two measured elevations.
grade = np.clip(np.gradient(base), 0.004, 0.103)
h = np.cumsum(grade)
h = 705 + (h - h[60]) * 380 / (h[5091] - h[60])
gs = np.gradient(line, axis=0)
head = np.unwrap(np.arctan2(-gs[:, 0], gs[:, 1]))
curve = gaussian_filter1d(np.gradient(head), 6)
right = np.c_[-np.cos(head), -np.sin(head)]
print(
    "Start / finish",
    ll(line[[60, 5091]]),
    "length",
    chainage(np.c_[line, h])[5091] - chainage(np.c_[line, h])[60],
)
print(
    "Grade",
    np.percentile(np.gradient(h), [0, 50, 100]),
    "height delta",
    np.percentile(h - ti, [0, 50, 100]),
)
for i in [
    0,
    150,
    350,
    380,
    520,
    635,
    800,
    875,
    1000,
    1138,
    1240,
    1565,
    1810,
    2040,
    2150,
    2580,
    2760,
    2855,
    3088,
    3390,
    3540,
    3950,
    4150,
    4550,
    4900,
    5031,
]:
    print(
        i,
        line[i + 60].astype(int),
        round(h[i + 60], 1),
        round(ti[i + 60], 1),
        cover(line[i + 60 : i + 61] + right[i + 60] * np.arange(-40, 50, 10)[:, None]),
    )
# Locate turn warnings from the smoothed centreline, keeping geographic labels for the course.
regions = [
    (105, 225),
    (310, 409),
    (460, 577),
    (599, 658),
    (658, 716),
    (733, 809),
    (812, 875),
    (917, 1047),
    (1067, 1159),
    (1192, 1274),
    (1488, 1603),
    (1608, 1676),
    (1750, 1883),
    (1884, 1960),
    (2012, 2115),
    (2116, 2210),
    (2393, 2472),
    (2534, 2623),
    (2624, 2750),
    (2760, 2895),
    (2980, 3089),
    (3220, 3283),
    (3284, 3420),
    (3506, 3679),
    (3747, 3812),
    (3820, 3967),
    (4090, 4234),
    (4624, 4712),
    (4713, 4849),
]
hairpins = [10, 14, 17, 26]
turns = []
for i, (l, u) in enumerate(regions):
    ids = np.arange(l, u) + 60
    ks = curve[ids]
    peak = ks[np.argmax(np.abs(ks))]
    ids = ids[ks / peak > 0.21]
    if len(ids) < 3:
        continue
    first, last = ids[0], ids[-1]
    print(
        i,
        first - 60,
        last - 60,
        round(np.rad2deg(head[last] - head[first])),
        round(peak, 3),
        "*" if i in hairpins else "",
    )
    turns.append(
        [
            int(first - 60),
            int(last - 60),
            round(np.rad2deg(head[last] - head[first])),
            round(float(peak), 5),
            int(i in hairpins),
        ]
    )
roadTree = cKDTree(line)


def heights(q):
    dist, ind = roadTree.query(q)
    val = tin(q)
    # Blend into cut/fill slopes outside the 6 m carriageway.
    raw = val + (h[ind] - ti[ind]) * np.minimum(1, np.maximum(0, (67 - dist) / 57))
    t = np.minimum(1, np.maximum(0, (dist - 3.52) / 9))
    height = (
        h[ind]
        - 0.13
        + np.clip(
            (raw - h[ind] + 0.13) * (0.53 + 0.47 * t),
            -(dist - 3.5).clip(0) * 0.91,
            (dist - 3.5).clip(0) * 1.25,
        )
    )
    height = np.where(dist > 69, val, height)
    return height, dist, ind


houses = []
paths = []
clear = []
for k, n in w.items():
    a = tags(n)
    if not (
        "building" in a
        or a.get("highway")
        in (
            "track",
            "service",
            "unclassified",
            "living_street",
            "residential",
            "tertiary",
        )
        or a.get("amenity") == "parking"
    ):
        continue
    q = nodes(n)
    if roadTree.query(q)[0].min() > 450:
        continue
    if "building" in a:
        if len(q) < 4:
            continue
        pg = Polygon(q).minimum_rotated_rectangle
        if pg.area < 10:
            continue
        corners = np.array(pg.exterior.coords)[:4]
        center = corners.mean(axis=0)
        lengths = chainage(corners)
        yaw = np.arctan2(*(corners[1] - corners[0])[::-1])
        houses.append(
            [
                *np.round(center, 2),
                round(heights(center[None, :])[0][0], 2),
                round(lengths[1], 1),
                round(lengths[2] - lengths[1], 1),
                round(yaw, 3),
                a.get("name", ""),
            ]
        )
        clear.append(pg.buffer(2))
    elif a.get("amenity") == "parking" and len(q) > 3:
        clear.append(Polygon(q))
    elif k not in roadIds:
        path = LineString(q)
        if path.length < 5:
            continue
        ds = np.arange(0, path.length, 4)
        pts = np.array([path.interpolate(i).coords[0] for i in ds])
        heights0, dist, ind = heights(pts)
        a0 = dist < 145
        if not np.any(a0):
            continue
        start = max(0, np.argmax(a0) - 1)
        end = len(a0) - np.argmax(a0[::-1])
        pts, heights0 = pts[start:end], heights0[start:end]
        if len(pts) < 2:
            continue
        clear.append(LineString(pts).buffer(3.2))
        paths.append(
            [
                int(a.get("highway") == "track"),
                np.round(np.c_[pts, gaussian_filter1d(heights0, 1.1)], 2).tolist(),
            ]
        )
print(len(houses), "buildings", len(paths), "side roads")
with open(out / "course.js", "w", encoding="utf-8", newline="\n") as f:
    f.write(
        "// SP76 line and features © OpenStreetMap contributors (ODbL 1.0). See sources in the course guide.\n"
    )
    f.write(
        js("line", np.round(np.c_[line[:, 0], h, line[:, 1], head, curve], 5).tolist())
    )
    f.write(js("rawTurns", turns))
    f.write(js("buildings", houses))
    f.write(js("paths", paths))
# Revolving terrain density around the ribbon, stitched using Delaunay.
grids = [line + right * sign * v for v in [3.47, 5.75, 10, 17] for sign in (-1, 1)]
P = [q[:: 2 if j < 2 else 4 if j < 4 else 6] for j, q in enumerate(grids)]
for step, dmax, extent in [
    (6, 105, 2050),
    (15, 390, 2350),
    (45, 1400, 3200),
    (140, 6100, 8200),
    (360, 21000, 20800),
]:
    vs = np.arange(-extent, extent, step)
    q = np.array(np.meshgrid(vs, vs)).reshape(2, -1).T
    q = q + rng.uniform(-0.38, 0.38, size=q.shape) * step
    dist, idx = roadTree.query(q)
    dmin = 0 if step == 6 else prev
    select = (dist > dmin) & (dist <= dmax)
    if step == 6:
        select &= (dist > 8.5) | ((idx == 0) | (idx == len(m) - 1))
    P.append(q[select])
    prev = dmax
v = np.vstack(P)
y, dist, idx = heights(v)
y += rng.uniform(-1, 1, len(v)) * np.clip((dist - 5) * 0.032, 0, 0.37)
# The pavement is a separate mesh with a small clearance above its supporting ground.
tri = Delaunay(v)
print("Mesh", len(v), len(tri.simplices))
# Statistically place species in actual forest cells, excluding the road, clearings and buildings.
from shapely import contains_xy, union_all, prepare

avoid = union_all(clear)
prepare(avoid)


def nearHeight(q):
    j = tri.find_simplex(q)
    w = tri.transform[j]
    c = np.einsum("ijk,ik->ij", w[:, :2], q - w[:, 2])
    z = np.column_stack([c, 1 - c.sum(axis=1)])
    return np.sum(z * y[tri.simplices[j]], axis=1)


trees = []
for step, rmin, rmax in [
    (3.9, 5.4, 50),
    (7.7, 50, 135),
    (14, 135, 360),
    (27, 360, 660),
]:
    q = (
        np.array(
            np.meshgrid(np.arange(-1100, 1100, step), np.arange(-2350, 2210, step))
        )
        .reshape(2, -1)
        .T
    )
    q = q + rng.uniform(-0.45, 0.45, q.shape) * step
    d, j = roadTree.query(q)
    ok = (d >= rmin) & (d < rmax)
    q, d, j = q[ok], d[ok], j[ok]
    biome = cover(q)
    ok = (biome == 10) & ~contains_xy(avoid, *q.T)
    ok &= ~((j < 235) & (d < 10))
    ok &= ~((j > 4250) & (d < 23))
    q, d, j = q[ok], d[ok], j[ok]
    hTree = (
        rng.uniform(7, 15, len(q))
        * np.clip(d / 10, 0.6, 1)
        * min(1.38, 1 + step * 0.009)
    )
    yTree = nearHeight(q)
    species = rng.choice([0, 1, 2, 3], len(q), p=[0.21, 0.33, 0.23, 0.23])
    pine = (j >= 1700) & (j <= 3050)
    species[pine] = rng.choice([0, 1, 2, 3], pine.sum(), p=[0.1, 0.55, 0.27, 0.08])
    trees.append(np.c_[q[:, 0], yTree, q[:, 1], hTree, species, d])
trees = np.vstack(trees)
print(len(trees), "trees")
# Geo mesh in quantised local coordinates. Distances are in metres.
V = np.c_[v[:, 0], y, v[:, 1], cover(v), np.minimum(dist, 3200)]
with open(out / "montagna.bin", "wb") as f:
    f.write(struct.pack("<III", len(V), len(tri.simplices), len(trees)))
    f.write(np.round(V[:, :3] * 100).astype("<i4").tobytes())
    f.write(np.round(V[:, 3:] * [1, 10]).astype("<u2").tobytes())
    f.write(tri.simplices[:, ::-1].astype("<u4").tobytes())
    f.write(np.round(trees * [10, 10, 10, 10, 1, 10]).astype("<i2").tobytes())
