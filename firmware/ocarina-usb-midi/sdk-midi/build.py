#!/usr/bin/env python3
"""Build the Ocarina USB-MIDI firmware (flash image, or --ram for a RAM test image)."""
import argparse, hashlib, json, os, pathlib, re, subprocess
HERE = pathlib.Path(__file__).resolve().parent
# Toolchain/SDK workspace (not in git): see README "Toolchain setup".
SCRATCH = pathlib.Path(os.environ.get('OCARINA_SCRATCH', HERE.parent / 'toolchain'))
if not (SCRATCH / 'pi32v2-llvm/bin').is_dir():
    raise SystemExit('Toolchain not found at %s. Set OCARINA_SCRATCH or create firmware/ocarina-usb-midi/toolchain (see README).' % SCRATCH)
SDK = SCRATCH / 'fw-AD16N/sdk'
BIN = SCRATCH / 'pi32v2-llvm/bin'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--ram',action='store_true',help='Link a temporary probe for RAM entry 0x101600; no flash image changes')
parser.add_argument("--synth", action="store_true", help="Build the SysEx synth for flash or RAM")
parser.add_argument('--returning',action='store_true',help='Build a RAM startup diagnostic that returns to the existing bootloader')
parser.add_argument('--trace-usb',action='store_true',help='Bounded USB takeover with a RAM trace and bootloader restart')
parser.add_argument('--recovery-only',action='store_true',help='Control for --trace-usb: restart bootloader without SDK takeover')
parser.add_argument('--trace-stop-after',type=int,choices=[4,6,7],help='Trace checkpoint: SIE setup, endpoint setup, or short ISR polling')
parser.add_argument('--diag-level',type=int,choices=[1,2,3,4,5,6,7],default=3)
parser.add_argument('--split', action='store_true', help='Read-only octave split RAM trial')
parser.add_argument('--audio', action='store_true', help='RAM-only USB audio and MIDI')
parser.add_argument('--persistent-usb', action='store_true', help='Offline synth candidate with persistent USB settings')
parser.add_argument('--live-audio', action='store_true', help='Write-free USB timing experiment')
args=parser.parse_args()
if args.live_audio and not args.audio: parser.error('--live-audio requires --ram --synth --audio')
if args.persistent_usb and (not args.synth or args.ram or args.audio or args.split):
    parser.error('--persistent-usb requires --synth and cannot be a RAM trial')
if args.audio and (not args.ram or not args.synth or args.split):
    parser.error('--audio requires --ram --synth without --split')
if args.split and not (args.ram and args.synth): parser.error('--split needs --ram --synth')
if args.returning and not args.ram: parser.error('--returning requires --ram')
if args.recovery_only and not args.trace_usb: parser.error('--recovery-only requires --trace-usb')
if args.trace_usb and (not args.ram or args.returning): parser.error('--trace-usb requires --ram without --returning')
if args.trace_stop_after and (not args.trace_usb or args.recovery_only): parser.error('--trace-stop-after requires --trace-usb without --recovery-only')
BUILD = HERE / (('build-boot-return' if args.recovery_only else 'build-usb-trace') if args.trace_usb else (('build-diagnostic'+str(args.diag_level)) if args.returning else ('build-ram' if args.ram else 'build')))
if args.synth:
    if args.returning or args.trace_usb: parser.error("--synth cannot be combined with diagnostics")
    BUILD = BUILD / ("live-audio" if args.live_audio else "persistent-usb" if args.persistent_usb else "audio" if args.audio else "split" if args.split else "synth")
if args.trace_stop_after: BUILD=HERE/('build-usb-stage'+str(args.trace_stop_after))
BUILD.mkdir(parents=True, exist_ok=True)
includes = re.findall(r'-I([^\s\\]+)', (SDK / 'Makefile').read_text())
flags = ['-target', 'pi32v2', '-Oz', '-ffunction-sections', '-fdata-sections', '-fno-builtin', '-mllvm', '-pi32v2-large-program=true', '-DCONFIG_CPU_UC03=1', '-DCONFIG_CPU_UC04=1', '-D__FPGA=0', '-DD_IS_FLASH_SYSTEM']
if args.persistent_usb: flags += ["-DUSB_CAPTURE=1", "-DPERSISTENT_USB=1"]
if args.live_audio: flags += ["-DLIVE_AUDIO=1"]
if args.audio: flags += ["-DUSB_CAPTURE=1"]
if args.split: flags += ["-DOCTAVE_TRIAL=1"]
if args.ram: flags += ['-DRAM_PROBE=1']
if args.synth: flags += ["-DSYNTH_TRIAL=1","-fno-jump-tables"]
if args.synth and not args.ram: flags += ["-DSRAM_PLAYBACK=1"]
if args.returning: flags += ['-DRETURN_DIAGNOSTIC=1','-DDIAG_LEVEL='+str(args.diag_level)]
if args.trace_usb: flags += ['-DUSB_TRACE=1', '-DUSB_TRACE_RECOVERY_ONLY='+str(int(args.recovery_only)), '-DUSB_TRACE_STOP_AFTER='+str(args.trace_stop_after or 0)]
flags += ['-I'+str(HERE/'sys_inc'), '-I'+str(HERE)] + ['-I'+str(SDK/p) for p in includes]
def run(args):
    
    result=subprocess.run([str(a) for a in args], capture_output=True, text=True)
    with (BUILD/'compiler.log').open('a') as log:
        log.write(result.stdout + result.stderr)
    if result.returncode:
        print(result.stderr); raise SystemExit(result.returncode)
if not args.returning and not args.trace_usb:
    stock = pathlib.Path(os.environ.get("OCARINA_STOCK_APP", SCRATCH/"fw077_out_400/files/app.bin"))
    run(["node","--experimental-strip-types",HERE/"music_tables.mjs",stock,BUILD/"music_tables.h"] + (["--synth"] if args.synth else []))
    flags += ["-I"+str(BUILD)]
objs=[]
(BUILD/'compiler.log').write_text('')
for name in ['usb', 'usb_phy', 'usb_setup', 'gpio_hw', 'gpio', 'efuse_otp', 'otp', 'icache']:
    out=BUILD/(name+'.o')
    ir=BUILD/(name+'-optimized.ll')
    run([BIN/'pi32v2-clang', '-x', 'ir', '-target', 'pi32v2', '-Oz', '-S', '-emit-llvm', SCRATCH/'ocarina_sdk_midi'/(name+'.o'), '-o', ir])
    source=ir.read_text()
    # The generic backend emits umin, absent on r1. Keep vendor logic but
    # lower the optimized IR intrinsic to a separately assembled ABI helper.
    patched=source.replace('@llvm.umin.i32','@ocarina_r1_umin').replace('@llvm.umin.i16','@ocarina_r1_umin16')
    ir.write_text(patched)
    run([BIN/'pi32v2-clang', '-x', 'ir', '-target', 'pi32v2', '-Oz', '-mllvm', '-pi32v2-large-program=true', '-ffunction-sections', '-fdata-sections', '-c', ir, '-o', out])
    objs.append(out)
usb_config_source=SDK/'apps/app/bsp/common/usb/device/usb_device_config.c'
if args.trace_usb:
    # Instrument the vendor ISR at its existing interrupt read, without an
    # additional read of clear-on-read interrupt status registers.
    source=usb_config_source.read_text()
    before='    intr_usb &= intr_usbe;'
    after='            usb_control_transfer(usb_device);'
    if source.count(before)!=1 or source.count(after)!=1:
        raise SystemExit('Vendor ISR changed; review trace insertion points')
    source='#include "usb_trace.h"\n'+source.replace(before,'    ocarina_trace_interrupt(usb_id, intr_usb, intr_tx, intr_rx, intr_usbe, intr_txe, intr_rxe);\n'+before)
    source=source.replace(after,after+'\n            ocarina_trace_ep0_return();')
    usb_config_source=BUILD/'usb_device_config-trace.c'
    usb_config_source.write_text(source)
sources=[HERE/'r1_compat.S', HERE/'main.c', HERE/('startup-return.S' if args.returning else 'startup.S'), usb_config_source]
if args.trace_usb: sources += [HERE/'usb_trace.c', HERE/'boot-return.S']
for src in sources:
    out=BUILD/(src.stem+'.o')
    run([BIN/'pi32v2-clang', *flags, '-c', src, '-o', out])
    objs.append(out)
keep=['--undefined=usb_device_config'] if args.returning and args.diag_level>=4 else []
run([BIN/'pi32v2-ld.lld', '--gc-sections', *keep, '-T', HERE/('linker-ram.ld' if args.ram else 'linker.ld'), '-Map='+str(BUILD/'probe.map'), '-o', BUILD/'probe.elf', *objs])
run([BIN/'pi32v2-objcopy', '-O', 'binary', BUILD/'probe.elf', BUILD/'probe.bin'])
size=(BUILD/'probe.bin').stat().st_size
if args.persistent_usb and size > 0x4f00: raise SystemExit("Exceeds five-sector synth prefix")
if size > (0x5600 if args.ram else 0x30000): raise SystemExit('Image too large: '+str(size))
manifest={'file':'probe.bin','size':size,'entry':0x101600 if args.ram else 0x04000100,'sha256':hashlib.sha256((BUILD/'probe.bin').read_bytes()).hexdigest(),'mode':('ram-boot-return' if args.recovery_only else 'ram-usb-trace') if args.trace_usb else ('ram-diagnostic' if args.returning else ('ram' if args.ram else 'flash-candidate')),'diagnostic_level':args.diag_level if args.returning else None,'status':'Build artifact. See README for hardware test coverage.'}
if args.trace_stop_after: manifest.update(mode='ram-usb-stage',trace_stop_after=args.trace_stop_after)
(BUILD/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Image bytes:', size)
print('Candidate only:', BUILD/'probe.bin')
