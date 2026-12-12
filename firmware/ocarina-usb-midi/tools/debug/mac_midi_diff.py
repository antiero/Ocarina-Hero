#!/usr/bin/env python3
"""Live USB-MIDI I2C (b0, b1, b2, PB5) & note inspector (no sudo required)."""
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).resolve().parents[1]))
import sys
import time
import mido


def find_ocarina_port():
    for name in mido.get_input_names():
        if "Ocarina" in name:
            return name
    return None


def main():
    port_name = find_ocarina_port()
    if not port_name:
        print("Ocarina USB-MIDI not found. Available inputs:", mido.get_input_names())
        sys.exit(1)

    print(f"Connected to: {port_name}", flush=True)
    cc = {16: 0, 17: 0, 18: 0, 19: 0}
    deadline = time.monotonic() + float(sys.argv[1]) if len(sys.argv) > 1 else None

    with mido.open_input(port_name) as port:
        try:
            while deadline is None or time.monotonic() < deadline:
                for msg in port.iter_pending():
                    ts = time.strftime("%H:%M:%S")
                    if msg.type == "control_change" and msg.control in cc:
                        cc[msg.control] = msg.value & 0x7F
                        if msg.control == 19:
                            f = cc[19]
                            b0 = cc[16] | ((f & 1) << 7)
                            b1 = cc[17] | (((f >> 1) & 1) << 7)
                            b2 = cc[18] | (((f >> 2) & 1) << 7)
                            pb5 = (f >> 3) & 1
                            mask = (b0 << 8) | b1
                            print(f"[{ts}] b0=0x{b0:02X} b1=0x{b1:02X} b2=0x{b2:02X} mask=0x{mask:04X} PB5={pb5}", flush=True)
                    elif msg.type == "control_change" and msg.control in (20, 21, 22):
                        if msg.control == 20:
                            print(f"[{ts}] i2c_stage={msg.value}", flush=True)
                        elif msg.control == 21:
                            print(f"[{ts}] i2c_addr=0x{msg.value:02X}", flush=True)
                        else:
                            v = msg.value
                            print(f"[{ts}] PB5={v&1} PB6={(v>>1)&1} PB7(SCL)={(v>>2)&1} PB8(SDA)={(v>>3)&1}", flush=True)
                    elif msg.type in ("note_on", "note_off"):
                        print(f"[{ts}] {msg.type.upper():8s} note={msg.note} vel={msg.velocity}", flush=True)
                time.sleep(0.01)
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
