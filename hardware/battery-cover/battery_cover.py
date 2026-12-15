#!/usr/bin/env python3
"""Parametric USB-C battery cover for the HORI NSX-261 ocarina.

Run:  python3 battery_cover.py
Writes battery_cover.stl, outline_1to1.svg and preview PNGs next to this file.
Needs only numpy (Pillow for the previews).

Coordinates, looking at the outside of the cover as it sits on the ocarina
(pointed tip on the left, hook edge at the top):
  x  along the ocarina: 0 = end toward the pointed tip, L = end toward the speaker
  y  across the cover: +y = edge with the two hooks, -y = edge with the screw tab
     (the side where the HORI screw pocket is)
  z  out of the ocarina (the cover's arch peaks at y = 0)

Version 2 changes, from a test print: the part was mirrored end to end, so the
USB-C hole and hooks were at the wrong end. The hooks moved 3.4 mm toward the
speaker end, the hole moved to the pointed end, and the screw tab was replaced
by two snap latches that catch under the compartment lip.

Version 4 change, from a test print: the pointed end sat flush but the speaker
end stood about 3 mm proud in the middle, because the ocarina's body is flatter
there. The arch radius now grows from R_TIP at the pointed end to R_SPK at the
speaker end. The long edges stay at the same height, so the hooks and latches
still line up.

Version 5 changes, from a test print that cracked across the USB-C hole when
the pointed-end corner was pressed down: the HORI cover's long edges curve down
over the last ~30 mm toward the pointed end, following the body, so they now do
too (EDGE_DROP), while the middle of that end stays where it sat flush. The
shell is thicker (2.0 mm, grown inward) and two stiffening rails run along the
inside of the long edges, like the skirt on the HORI cover.

Version 6 change: the snap latches needed too much force and the cover cracked
when pressed in, so they are gone. Like the HORI cover, the -y edge now has a
screw tab that drops into the body's screw pocket: a boss about 8 mm below the
edge, with a flat seat for the screw head about 4 mm below the edge.

Version 7 change: the version 6 tab was a wide block with a flat top, which
didn't follow the body's curve or fit the round cup around the screw insert.
Now, like the HORI cover, the shell's curve carries on past the edge as a short
neck, and a slim round boss hangs under it into the cup, with the screw head
recessed into its sloping top.

Version 8 change, from a test fit: the hole sat about 1.6 mm toward the speaker
end of the brass insert and slightly inside it, so the tab moved 1.6 mm toward
the pointed end and 0.5 mm outward. The screw hole is a little wider (3.2 mm)
to allow for small errors, and the head recess narrower so the boss wall
around it is thicker.

All sizes are millimetres. The values were measured from flatbed scans and
photos, so treat them as first estimates: check the fit and adjust them here.
"""

import math
import os
import struct

import numpy as np

# ---------------------------------------------------------------- parameters
L = 56.0            # length along the ocarina
W = 30.4            # width across, measured flat (chord, not along the curve)
R_TIP = 20.5        # sets the arch height at the pointed end (x = 0): sat flush
R_SPK = 34.0        # sets the arch height at the speaker end (x = L): flatter body
EDGE_DROP = 2.5     # how far the long edges curve down at the pointed end
DROOP_LEN = 30.0    # length over which they curve down, from the pointed end
T = 2.0             # shell thickness (grows inward; the outside is unchanged)
CORNER_R = 1.5      # plan-view corner radius

# USB-C opening: a rounded slot right above the port, long side along x.
# The plug stands straight up out of the port, so it passes through this hole.
HOLE_X = 11.5       # centre, from the pointed end (port is ~3.4 mm toward the
                    # tip from the nearer hook notch, measured in photos)
HOLE_Y = 6.2        # centre, toward the hook edge
HOLE_LEN = 17.0     # along x  (plug overmold length + clearance)
HOLE_WID = 10.0     # across   (plug overmold thickness + clearance)

# Two hooks on the +y edge (spacing confirmed by the test print)
HOOK_XS = (14.9, 42.3)
HOOK_W = 4.0        # width along x
HOOK_OUT = 1.8      # foot reach beyond the cover edge
HOOK_DROP = 3.4     # foot underside below the cover's edge height
HOOK_FOOT_T = 1.2
HOOK_LEG_T = 1.4
HOOK_INSET = 0.6    # leg's outer face sits this far inside the edge

# Screw tab on the -y edge, like the HORI cover's. The shell's curve carries
# on past the edge as a short neck to a slim round boss, which drops into the
# round cup around the brass insert in the body's screw pocket. The screw runs
# straight down (along z), as on the original. Measured from photos.
TAB_X = 29.5        # screw centre, from the pointed end (v7 test fit: insert
                    # was 1.6 mm toward the pointed end of 31.1)
SCREW_OUT = 4.7     # screw centre, beyond the cover's edge (plan view)
BOSS_D = 6.0        # boss diameter (the cup around the insert is ~7.3 mm)
BOSS_DROP = 8.2     # boss underside below the edge: it rests in the cup
BOSS_TIP_D = 5.3    # boss diameter at its foot (taper as a lead-in)
HEAD_D = 5.0        # recess for the screw head (HORI pan head is ~4.5 mm)
SEAT_DROP = 4.3     # screw-head seat, below the edge
SCREW_D = 3.2       # clearance hole for the HORI self-tapping screw, with slack

# Stiffening rails along the inside of both long edges
RAIL_X0, RAIL_X1 = 3.0, L - 3.0   # kept clear of the compartment's end walls
RAIL_INSET = 0.8    # outer face this far inside the edge
RAIL_T = 1.4        # thickness across
RAIL_DROP = 3.0     # bottom sits this far below the local edge height
                    # (the hook feet already reach 3.4 mm, so it clears the body)

DV = 0.3            # mesh strip height; smaller = smoother arch
DU = 1.0            # mesh spacing along x, so the changing arch stays smooth


# ------------------------------------------------------------ 2-D helpers
def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n),
             cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def rounded_rect(x0, y0, x1, y1, r, n=10):
    p = []
    p += arc(x1 - r, y0 + r, r, -math.pi / 2, 0, n)
    p += arc(x1 - r, y1 - r, r, 0, math.pi / 2, n)
    p += arc(x0 + r, y1 - r, r, math.pi / 2, math.pi, n)
    p += arc(x0 + r, y0 + r, r, math.pi, 1.5 * math.pi, n)
    return p


def stadium(cx, cy, length, width, n=24):
    r = width / 2
    h = length / 2 - r
    return (arc(cx + h, cy, r, -math.pi / 2, math.pi / 2, n)
            + arc(cx - h, cy, r, math.pi / 2, 1.5 * math.pi, n))


def circle(cx, cy, r, n=48):
    return [(cx + r * math.cos(2 * math.pi * i / n),
             cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


# ------------------------------------------- region -> triangles (u, v)
def triangulate(rings, dv=DV, du=None):
    """Triangulate a polygon with holes (even-odd) in horizontal strips.

    Every triangle spans at most dv in v (and at most du in u, if given), so
    mapping the result onto a curved surface stays accurate.
    Returns (points, triangles) with triangles counter-clockwise.
    """
    edges = []
    for ring in rings:
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]
            if abs(a[1] - b[1]) > 1e-12:
                edges.append((a, b))
    vs = sorted({round(p[1], 9) for ring in rings for p in ring})
    levels = set(vs)
    for i in range(len(vs) - 1):
        n = int(math.ceil((vs[i + 1] - vs[i]) / dv))
        for k in range(1, n):
            levels.add(round(vs[i] + (vs[i + 1] - vs[i]) * k / n, 9))
    levels = sorted(levels)

    def u_at(e, v):
        (ua, va), (ub, vb) = e
        return ua + (v - va) * (ub - ua) / (vb - va)

    traps = []
    level_pts = {}
    for li in range(len(levels) - 1):
        v0, v1 = levels[li], levels[li + 1]
        vm = (v0 + v1) / 2
        cross = [e for e in edges if min(e[0][1], e[1][1]) < vm < max(e[0][1], e[1][1])]
        cross.sort(key=lambda e: u_at(e, vm))
        for k in range(0, len(cross) - 1, 2):
            l, r = cross[k], cross[k + 1]
            t = (li, u_at(l, v0), u_at(r, v0), u_at(l, v1), u_at(r, v1))
            traps.append(t)
            level_pts.setdefault(li, set()).update((round(t[1], 7), round(t[2], 7)))
            level_pts.setdefault(li + 1, set()).update((round(t[3], 7), round(t[4], 7)))
            if du:
                for lvl, a, b in ((li, t[1], t[2]), (li + 1, t[3], t[4])):
                    for k in range(math.ceil(a / du), math.floor(b / du) + 1):
                        if a + 1e-4 < k * du < b - 1e-4:
                            level_pts[lvl].add(round(k * du, 7))

    index = {}
    points = []

    def vid(u, v):
        key = (round(u, 7), round(v, 7))
        if key not in index:
            index[key] = len(points)
            points.append(key)
        return index[key]

    tris = []
    for li, l0, r0, l1, r1 in traps:
        v0, v1 = levels[li], levels[li + 1]
        bot = [u for u in sorted(level_pts[li]) if l0 - 1e-6 <= u <= r0 + 1e-6]
        top = [u for u in sorted(level_pts[li + 1]) if l1 - 1e-6 <= u <= r1 + 1e-6]
        B = [vid(u, v0) for u in bot]
        Tt = [vid(u, v1) for u in top]

        def pos(u, lo, hi):
            return 0.5 if hi - lo < 1e-9 else (u - lo) / (hi - lo)

        i = j = 0
        while i < len(B) - 1 or j < len(Tt) - 1:
            adv_b = j == len(Tt) - 1 or (
                i < len(B) - 1 and pos(bot[i + 1], l0, r0) <= pos(top[j + 1], l1, r1))
            if adv_b:
                tris.append((B[i], B[i + 1], Tt[j]))
                i += 1
            else:
                tris.append((B[i], Tt[j + 1], Tt[j]))
                j += 1
    return np.array(points, float), tris


# ------------------------------------------------ region -> closed solid
def solid(rings, top_map, bot_map, dv=DV, du=None):
    pts, tris = triangulate(rings, dv, du)
    n = len(pts)
    top = np.array([top_map(u, v) for u, v in pts])
    bot = np.array([bot_map(u, v) for u, v in pts])
    verts = np.vstack([top, bot])
    faces = [t for t in tris] + [(c + n, b + n, a + n) for a, b, c in tris]
    count = {}
    for a, b, c in tris:
        for e in ((a, b), (b, c), (c, a)):
            k = (min(e), max(e))
            count[k] = count.get(k, 0) + 1
    for a, b, c in tris:
        for p, q in ((a, b), (b, c), (c, a)):
            if count[(min(p, q), max(p, q))] == 1:
                faces.append((q, p, p + n))
                faces.append((q, p + n, q + n))
    faces = np.array(faces)
    tri = verts[faces]
    vol = np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() / 6
    if vol < 0:
        faces = faces[:, ::-1]
    return verts, faces


def check_closed(faces):
    directed = {}
    for f in faces:
        for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            directed[e] = directed.get(e, 0) + 1
    return all(c == 1 and directed.get((e[1], e[0])) == 1 for e, c in directed.items())


# ------------------------------------------------------------- the parts
Z_EDGE = math.sqrt(R_TIP ** 2 - (W / 2) ** 2)   # height of both long edges


def crown(x):
    """Height of the arch's middle above Z_EDGE at x."""
    r = R_TIP + (R_SPK - R_TIP) * min(max(x / L, 0.0), 1.0)
    return r - math.sqrt(r * r - (W / 2) ** 2)


def drop(x):
    """How far the long edges sit below Z_EDGE at x (they curve down at the tip)."""
    return EDGE_DROP * max(0.0, (DROOP_LEN - x) / DROOP_LEN) ** 2


def edge_z(x):
    return Z_EDGE - drop(x)


def radius(x):
    """Arch radius at x: the circle through both edges and the middle."""
    s = crown(x) + drop(x)
    return (s * s + (W / 2) ** 2) / (2 * s)


def centre(x):
    return Z_EDGE + crown(x) - radius(x)


def z_out(x, y):
    r = radius(x)
    return centre(x) + math.sqrt(r * r - y * y)


def z_in(x, y):
    r = radius(x) - T
    return centre(x) + math.sqrt(r * r - y * y)


def inner_point(x, y):
    """Point on the inner surface under the outer point (x, y), along the radius."""
    r, c = radius(x), centre(x)
    k = (r - T) / r
    return (x, y * k, c + (z_out(x, y) - c) * k)


def screw_tab():
    """Neck, boss and head recess on the -y edge, as separate closed solids.

    The neck and the boss's top follow the shell's outer curve carried on past
    the edge. The boss is a round column straight down to BOSS_DROP; the head
    recess is a flat seat, cut into the sloping top.
    """
    e = edge_z(TAB_X)
    ys = -(W / 2 + SCREW_OUT)
    r = BOSS_D / 2
    # The neck stops at the head recess, so the hole stays open all round.
    hr = HEAD_D / 2
    neck = ([(TAB_X - r, -(W / 2 - 1.0)), (TAB_X + r, -(W / 2 - 1.0)),
             (TAB_X + r, ys), (TAB_X + hr, ys)]
            + arc(TAB_X, ys, hr, 0, math.pi, 24)[1:-1]
            + [(TAB_X - hr, ys), (TAB_X - r, ys)])
    outer = lambda x, y: (x, y, z_out(x, y))

    def boss_bottom(x, y):
        # Taper the outside of the boss to BOSS_TIP_D at its foot, so it guides
        # itself into the cup; the head recess wall stays straight.
        d = math.hypot(x - TAB_X, y - ys)
        hr = HEAD_D / 2
        k = min(max((d - hr) / (r - hr), 0.0), 1.0) * (r - BOSS_TIP_D / 2) / d if d else 0
        return (x - (x - TAB_X) * k, y - (y - ys) * k, e - BOSS_DROP)
    return [
        ("tab neck", solid([neck], lambda x, y: (x, y, z_out(x, y) - 0.01),
                           lambda x, y: (x, y, z_out(x, y) - T), du=DU)),
        ("tab boss", solid([circle(TAB_X, ys, r, 48), circle(TAB_X, ys, HEAD_D / 2, 40)],
                           outer, boss_bottom)),
        ("tab seat", solid([circle(TAB_X, ys, HEAD_D / 2 + 0.05, 40),
                            circle(TAB_X, ys, SCREW_D / 2, 32)],
                           lambda x, y: (x, y, min(z_out(x, y), e - SEAT_DROP)),
                           lambda x, y: (x, y, e - BOSS_DROP))),
    ]


def build():
    parts = []

    # Shell: plan outline minus the USB-C slot, wrapped onto the arch.
    outline = rounded_rect(0, -W / 2, L, W / 2, CORNER_R)
    hole = stadium(HOLE_X, HOLE_Y, HOLE_LEN, HOLE_WID)
    parts.append(("shell", solid(
        [outline, hole],
        lambda x, y: (x, y, z_out(x, y)),
        inner_point, du=DU)))

    parts += screw_tab()

    # Hooks: L-shaped profile pushed along x.
    y_lo = W / 2 - HOOK_INSET
    y_li = y_lo - HOOK_LEG_T
    for hx in HOOK_XS:
        foot_bot = edge_z(hx) - HOOK_DROP
        foot_top = foot_bot + HOOK_FOOT_T
        hook = [(y_li, foot_bot), (W / 2 + HOOK_OUT, foot_bot), (W / 2 + HOOK_OUT, foot_top),
                (y_lo, foot_top), (y_lo, z_out(hx, y_lo) - 0.5), (y_li, z_out(hx, y_li) - 0.5)]
        parts.append(("hook", solid(
            [hook], lambda y, z, hx=hx: (hx + HOOK_W / 2, y, z),
            lambda y, z, hx=hx: (hx - HOOK_W / 2, y, z))))

    # Rails: a strip along each long edge, from inside the shell down to a
    # fixed depth below the edge, following the edge as it curves down.
    y_out = W / 2 - RAIL_INSET
    y_in = y_out - RAIL_T
    for sgn in (1, -1):
        a, b = sorted((sgn * y_in, sgn * y_out))
        strip = [(RAIL_X0, a), (RAIL_X1, a), (RAIL_X1, b), (RAIL_X0, b)]
        parts.append(("rail", solid(
            [strip],
            lambda x, y: (x, y, z_out(x, y) - 0.5),
            lambda x, y: (x, y, edge_z(x) - RAIL_DROP), du=DU)))
    return parts


# ------------------------------------------------------------- outputs
def write_stl(path, parts):
    tris = []
    for _, (v, f) in parts:
        tris.append(v[f])
    tri = np.concatenate(tris)
    tri = tri.copy()
    tri[..., 2] -= tri[..., 2].min()          # sit on the build plate, arch up
    with open(path, "wb") as fh:
        fh.write(b"HORI NSX-261 USB-C battery cover".ljust(80, b" "))
        fh.write(struct.pack("<I", len(tri)))
        for t in tri:
            n = np.cross(t[1] - t[0], t[2] - t[0])
            n = n / (np.linalg.norm(n) or 1)
            fh.write(struct.pack("<12fH", *n, *t[0], *t[1], *t[2], 0))
    return tri


def write_svg(path):
    """1:1 plan outline to print on paper and lay the original cover over."""
    pad = 12
    w, h = L + 2 * pad, W + 2 * pad
    def P(x, y):  # svg y grows downward; put +y (hooks) at the top
        return f"{x + pad:.3f},{h / 2 - y:.3f}"
    out = rounded_rect(0, -W / 2, L, W / 2, CORNER_R)
    hole = stadium(HOLE_X, HOLE_Y, HOLE_LEN, HOLE_WID)
    poly = lambda pts, extra="": f'<polygon points="{" ".join(P(*p) for p in pts)}" fill="none" stroke="black" stroke-width="0.25" {extra}/>'
    hooks = "".join(
        f'<rect x="{hx - HOOK_W / 2 + pad:.2f}" y="{h / 2 - W / 2 - HOOK_OUT:.2f}" width="{HOOK_W}" height="{HOOK_OUT}" fill="none" stroke="black" stroke-width="0.25"/>'
        for hx in HOOK_XS)
    ys = -(W / 2 + SCREW_OUT)
    r = BOSS_D / 2
    tab = ([(TAB_X + r, -W / 2)] + arc(TAB_X, ys, r, 0, -math.pi, 24)
           + [(TAB_X - r, -W / 2)])
    hooks += f'<polyline points="{" ".join(P(*p) for p in tab)}" fill="none" stroke="black" stroke-width="0.25"/>'
    hooks += poly(circle(TAB_X, ys, SCREW_D / 2, 32))
    ruler = "".join(
        f'<line x1="{pad + i * 10}" y1="{h - 4}" x2="{pad + i * 10}" y2="{h - 6 if i % 5 else h - 8}" stroke="black" stroke-width="0.25"/>'
        for i in range(6))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{w}mm" height="{h}mm" viewBox="0 0 {w} {h}">
{poly(out)}{poly(hole, 'stroke-dasharray="1,1"')}{hooks}
<line x1="{pad}" y1="{h - 4}" x2="{pad + 50}" y2="{h - 4}" stroke="black" stroke-width="0.25"/>{ruler}
<text x="{pad}" y="{h - 1}" font-size="2.2" font-family="sans-serif">50 mm: print at 100% and check this line first</text>
<text x="{pad}" y="5" font-size="2.2" font-family="sans-serif">outside view: hook edge at top, pointed end at left; dashed = USB-C opening</text>
</svg>'''
    with open(path, "w") as fh:
        fh.write(svg)


def render(path, tri, view):
    from PIL import Image, ImageDraw
    az, el = view
    a, e = math.radians(az), math.radians(el)
    Rz = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, math.cos(e), -math.sin(e)], [0, math.sin(e), math.cos(e)]])
    c = tri.reshape(-1, 3).mean(0)
    p = (tri - c) @ Rz.T @ Rx.T
    size, scale = 900, 11.0
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    light = np.array([0.3, -0.5, 0.8]); light /= np.linalg.norm(light)
    shade = np.clip(np.abs(n @ light), 0, 1)
    order = np.argsort(p[:, :, 1].mean(1))[::-1]   # far (large y) first
    img = Image.new("RGB", (size, size), (245, 245, 245))
    d = ImageDraw.Draw(img)
    for i in order:
        pts = [(size / 2 + q[0] * scale, size / 2 - q[2] * scale) for q in p[i]]
        s = 0.35 + 0.65 * shade[i]
        col = (int(40 * s), int(100 * s), int(200 * s))
        d.polygon(pts, fill=col, outline=col)
    img.save(path)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    parts = build()
    for name, (v, f) in parts:
        assert check_closed(f), f"{name} is not a closed mesh"
    tri = write_stl(os.path.join(here, "battery_cover.stl"), parts)
    write_svg(os.path.join(here, "outline_1to1.svg"))
    ext = tri.reshape(-1, 3)
    print(f"{len(tri)} triangles; size {np.ptp(ext[:, 0]):.1f} x {np.ptp(ext[:, 1]):.1f} x {np.ptp(ext[:, 2]):.1f} mm")
    try:
        render(os.path.join(here, "preview_top.png"), tri, (0, 90))
        render(os.path.join(here, "preview_inside.png"), tri, (150, -35))
        render(os.path.join(here, "preview_end.png"), tri, (90, 0))
    except ImportError:
        pass


if __name__ == "__main__":
    main()
