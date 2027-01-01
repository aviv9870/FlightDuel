"""Generates src/shared/logo.json (108x108 canvas, art inside the adaptive-icon safe zone).
The same paths feed the SVG logo, the favicon and the Android vector drawables."""
import json, math, pathlib
shapes = []
def add(d, fill=None, stroke=None, w=0): shapes.append(dict(d=d, fill=fill, stroke=stroke, width=w))
def xf(pts, a, cx, cy, sc=1):
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    return [(round(cx+(x*c-y*s)*sc, 2), round(cy+(x*s+y*c)*sc, 2)) for x, y in pts]
def poly(pts): return 'M' + ' L'.join(f'{x},{y}' for x, y in pts) + ' Z'
def line(a, b): return f'M{a[0]},{a[1]} L{b[0]},{b[1]}'

# Airliner seen from above/behind while climbing: nose towards +x, then rotated
A, CX, CY, K = -32, 53.5, 64, .88
P = lambda pts: xf(pts, A, CX, CY, K)
nose, tail, far, near = P([(23, 0), (-20, -1), (-7, -17), (-9, 17)])
# Crossbar of the marionette control, tilted
B = lambda pts: xf(pts, -13, 54, 35)
left, right = B([(-21, 0), (21, 0)])
back, front = xf([(-10.5, 0), (10.5, 0)], 48, 54, 35)

# far wing + far stabiliser (darker, behind the fuselage)
add(poly(P([(6, -2), (-5, -18), (-9.5, -18), (-5, -2)])), '#0284c7')
add(poly(P([(-16, -1), (-21, -8), (-24, -8), (-22, -1)])), '#0284c7')
# strings that attach behind the fuselage
add(line(back, far), None, '#bae6fd', .9)
# fuselage
p = P([(-24, -1.6), (-10, -4), (12, -4), (20, -3.4), (25.5, 0), (20, 3.4), (12, 4), (-10, 4), (-24, 1.2)])
f = lambda q: f'{q[0]},{q[1]}'
add(f'M{f(p[0])} Q{f(p[1])} {f(P([(-4,-4)])[0])} L{f(p[2])} C{f(p[3])} {f(P([(25,-2.4)])[0])} {f(p[4])} C{f(P([(25,2.4)])[0])} {f(p[5])} {f(p[6])} L{f(P([(-4,4)])[0])} Q{f(p[7])} {f(p[8])} Z', '#f8fafc')
# cockpit
add(poly(P([(18, -2.6), (21.3, -1.7), (21.3, 1.7), (18, 2.6)])), '#0f2a4a')
# near wing, near stabiliser, tail fin stripe
add(poly(P([(8, 2), (-6.5, 19), (-12, 19), (-6, 2)])), '#38bdf8')
add(poly(P([(-15, .8), (-22, 9.5), (-25.5, 9.5), (-22.5, .8)])), '#38bdf8')
add(poly(P([(-14, -.7), (-24.5, -1.4), (-24.5, .9), (-14, .7)])), '#f59e0b')
# remaining strings, in front
for a, b in ((left, tail), (right, nose), (front, near)): add(line(a, b), None, '#bae6fd', .9)
# control cross (dark edge, gold, highlight)
add(line(back, front), None, '#b45309', 5.4); add(line(back, front), None, '#f59e0b', 3.8)
add(line(left, right), None, '#b45309', 6.2); add(line(left, right), None, '#fbbf24', 4.6)
add(line(*B([(-19, -1.1), (19, -1.1)])), None, '#fde68a', .9)
for q in (left, right, back, front, nose, tail, near, far):
    x, y = q; r = 1.3
    add(f'M{x-r:.2f},{y} a{r},{r} 0 1,0 {2*r},0 a{r},{r} 0 1,0 {-2*r},0 Z', '#e0f2fe')
pathlib.Path(__file__).parent.parent.joinpath('src/shared/logo.json').write_text(json.dumps(dict(size=108, crop=[20, 18, 68, 68], top='#16305c', bottom='#070c1a', shapes=shapes), indent=1) + '\n')
