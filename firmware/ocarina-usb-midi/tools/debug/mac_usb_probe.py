#!/usr/bin/env python3
"""Read-only USB access check. Never loads code, erases or writes flash."""
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).resolve().parents[1]))
import argparse
import struct
import sys
import usb.core
import usb.util
from usb.backend import libusb1

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--detach', action='store_true', help='Temporarily detach the macOS driver from the UC03 bootloader (sudo required); restore it on exit')
    args = parser.parse_args()
    detached = False
    claimed = False
    intf = None
    backend = libusb1.get_backend(find_library=lambda _: '/opt/homebrew/lib/libusb-1.0.dylib')
    if backend is None:
        print('libusb unavailable.'); return 1
    devices = list(usb.core.find(find_all=True, backend=backend))
    print('USB devices visible to this process:', len(devices))
    device = next((d for d in devices if (d.idVendor,d.idProduct)==(0x4c4a,0x3435)), None)
    if device is None:
        print('UC03 bootloader not found. Disconnect from UTM, then reconnect holding PLAY.')
        if not devices: print('Zero devices can also mean this process is restricted; try macOS Terminal.')
        return 2
    try:
        config = device[0]
        interfaces = list(config)
        print('UC03 bootloader found; interfaces:', [(i.bInterfaceNumber,i.bInterfaceClass) for i in interfaces])
        intf = next((i for i in interfaces if i.bInterfaceClass == 8),None)
        if intf is None:
            print('No mass-storage interface; not sending a command.'); return 3
        if args.detach:
            print('Temporarily detaching the driver for UC03 bootloader only...', flush=True)
            device.detach_kernel_driver(intf.bInterfaceNumber)
            detached = True
            print('Driver detached.', flush=True)
        usb.util.claim_interface(device,intf.bInterfaceNumber)
        claimed = True
        print('Interface claimed successfully.')
        ep_in=next(e for e in intf if e.bmAttributes & 3 == 2 and e.bEndpointAddress & 0x80)
        ep_out=next(e for e in intf if e.bmAttributes & 3 == 2 and not e.bEndpointAddress & 0x80)
        tag=0x4f434152
        # Standard SCSI INQUIRY, 36-byte reply; not a vendor flash command.
        cdb=bytes([0x12,0,0,0,36,0])
        cbw=struct.pack('<4sIIBBB',b'USBC',tag,36,0x80,0,len(cdb))+cdb.ljust(16,b'\0')
        ep_out.write(cbw,timeout=2000)
        data=bytes(ep_in.read(36,timeout=2000))
        csw=bytes(ep_in.read(13,timeout=2000))
        if len(csw)!=13 or csw[:4]!=b'USBS' or struct.unpack_from('<I',csw,4)[0]!=tag or csw[12]!=0:
            raise RuntimeError('Invalid or unsuccessful SCSI status: '+csw.hex())
        print('INQUIRY:',data[8:36].decode('ascii',errors='replace').strip())
        print('Native Mac transport works for INQUIRY. UC03 loading/flashing is still unverified.')
        return 0
    except (usb.core.USBError,RuntimeError,StopIteration,NotImplementedError) as error:
        print('USB access failed:',error)
        return 4
    finally:
        try:
            if claimed:
                usb.util.release_interface(device,intf.bInterfaceNumber)
            if detached:
                try:
                    device.attach_kernel_driver(intf.bInterfaceNumber)
                    print('macOS driver reattached.')
                except (usb.core.USBError,NotImplementedError) as error:
                    print('Could not reattach driver:',error)
                    print('Unplug/replug the Ocarina to restore normal driver matching.')
        finally:
            usb.util.dispose_resources(device)

if __name__=='__main__': sys.exit(main())
