import hid, time, sys
VID, PID = 0x0f0d, 0x0303
out, dur = sys.argv[1], float(sys.argv[2])
dev = hid.device(); dev.open(VID, PID)
t0 = time.time(); last = None; n = 0
with open(out, "w") as f:
    while time.time() - t0 < dur:
        r = dev.read(64, 200)
        if not r: continue
        n += 1
        if r != last:
            f.write(f"{time.time()-t0:8.3f} {bytes(r).hex(' ')}\n"); f.flush(); last = r
print("reports read:", n, "-> log", out)
