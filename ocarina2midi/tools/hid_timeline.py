import sys
prev = None
for l in open(sys.argv[1]):
    p = l.split()
    if not p: continue
    t = float(p[0]); v = [int(x, 16) for x in p[1:]]
    sel = (v[31], v[32], v[33])
    if sel == prev: continue
    bits = " ".join(f"{b:08b}" for b in sel)
    print(f"{t:7.2f}  b31..33 = {' '.join(f'{b:02x}' for b in sel)}   {bits}")
    prev = sel
