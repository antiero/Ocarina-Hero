import sys, struct
sys.path.insert(0, "/Users/ant/.gemini/antigravity/brain/e2e30233-6c1a-45df-99fd-6aa87253595d/scratch/jl-misctools/firmware")
from jltech.crc import jl_crc16
from jltech.cipher import jl_sfc_cipher

CHIPKEY = 0x1E81
APP_BASE = 0x2000

with open("../fw_077_from400.fw", "rb") as f:
    orig_fw = f.read()

with open("ocarina_midi.bin", "rb") as f:
    app_bin = bytearray(f.read())

# Pad app_bin to 512-byte boundary
if len(app_bin) % 512:
    app_bin.extend(b"\xff" * (512 - (len(app_bin) % 512)))

# Build app area (at 0x2000): 0x100 header/padding + app_bin
app_area = bytearray(b"\xff" * (0x100 + len(app_bin)))
app_area[0x100 : 0x100 + len(app_bin)] = app_bin

def make_entry(edcrc, eoff, esize, eflags, eresvd, eindex, name_bytes):
    ename = (name_bytes + b"\x00" + b"\xff" * 16)[:16]
    hdr = struct.pack("<HIIBBH16s", edcrc, eoff, esize, eflags, eresvd, eindex, ename)
    hcrc = jl_crc16(hdr)
    return struct.pack("<H30s", hcrc, hdr)

app_crc = jl_crc16(app_bin)
e_app    = make_entry(app_crc, 0x00000100, len(app_bin), 0x82, 0xFF, 0, b"app.bin")
e_vm     = make_entry(0xFFFF,  0x00033000, 0x00007000,   0x12, 0x81, 0, b"VM")
e_eeprom = make_entry(0xFFFF,  0x0003A000, 0x00006000,   0x92, 0x81, 1, b"EEPROM")

app_area[0x20:0x40] = e_app
app_area[0x40:0x60] = e_vm
e_area_tail = app_area[0x20:]
app_area[0x60:0x80] = e_eeprom

area_crc = jl_crc16(app_area[0x20:])
e_head = make_entry(area_crc, 0x04000100, len(app_area), 0x83, 0x02, 0, b"app_area_head")
app_area[0x00:0x20] = e_head

# Append minimal Res entry ("version", index=1) right after app_area so JLFS Res scan terminates cleanly
with open("../fw077_out_400/files/version", "rb") as f:
    ver_data = f.read()
res_crc = jl_crc16(ver_data)
res_entry = make_entry(res_crc, 0x20, 0x20 + len(ver_data), 0x82, 0xFF, 1, b"version")
res_block = res_entry + ver_data
if len(res_block) % 32:
    res_block += b"\xff" * (32 - (len(res_block) % 32))

payload = app_area + res_block
out = bytearray(orig_fw[:APP_BASE]) + payload
jl_sfc_cipher(out, APP_BASE, len(payload), APP_BASE, CHIPKEY)

# Save just the 0x2000+ app+res slice for safe flashing (leaves 0x0000..0x1FFF uboot untouched)
with open("ocarina_midi_app_area.bin", "wb") as f:
    f.write(out[APP_BASE:])

# Pad full .fw to 256 KiB
out.extend(b"\xff" * (0x40000 - len(out)))
with open("ocarina_midi.fw", "wb") as f:
    f.write(out)

print(f"Wrote ocarina_midi.fw ({len(out)} bytes) and ocarina_midi_app_area.bin ({len(payload)} bytes)")
