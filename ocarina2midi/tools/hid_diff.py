import sys
lines = [l.split() for l in open(sys.argv[1]) if l.strip()]
base = [int(x, 16) for x in lines[0][1:]]
print("baseline:", " ".join(f"{b:02x}" for b in base))
changed = set()
for l in lines:
    v = [int(x, 16) for x in l[1:]]
    for i, (a, b) in enumerate(zip(base, v)):
        if a != b: changed.add(i)
print("byte offsets that ever change:", sorted(changed))
