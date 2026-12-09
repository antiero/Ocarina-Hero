import hid, time, sys
VID, PID = 0x0f0d, 0x0303
paths = [d for d in hid.enumerate(VID, PID)]
for d in paths: print("iface", d.get("interface_number"), "usage_page", hex(d["usage_page"]), "usage", hex(d["usage"]), d["path"])
dev = hid.device(); dev.open(VID, PID); dev.set_nonblocking(False)
t0 = time.time(); n = 0; last = None
while time.time() - t0 < float(sys.argv[1] if len(sys.argv) > 1 else 1.5):
    r = dev.read(64, 200)
    if r:
        n += 1
        if r != last: print(f"{time.time()-t0:6.3f}", bytes(r).hex(" ")); last = r
print("reports read:", n)
