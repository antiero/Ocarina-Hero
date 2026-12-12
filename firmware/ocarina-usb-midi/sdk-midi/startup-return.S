    .section .start, "ax", @progbits
    .globl _start
    .type _start, @function
_start:
    /* Save the original bootloader context outside both program/BSS regions. */
    r3 = icfg
    cli
    r1 = 0x108800
    [r1+12] = r3
    [r1+16] = r0
    r0 = sp
    [r1+4] = r0
    r0 = rets
    [r1+8] = r0
    r0 = 0x4f434452
    [r1+0] = r0
    sp = 0x107f00

    /* Copy .ramcode from flash to RAM */
    r0 = _sramcode
    r1 = _sramcode_load
    r2 = _eramcode
    r2 = r2 - r0
    r2 = r2 >> 2
    if (r2 == 0) goto .Lcopy_data_init
.Lcopy_ramcode:
    r3 = [r1++=4]
    [r0++=4] = r3
    r2 += -1
    if (r2 != 0) goto .Lcopy_ramcode

.Lcopy_data_init:
    /* Copy .data from flash to RAM */
    r0 = _sdata
    r1 = _sdata_load
    r2 = _edata
    r2 = r2 - r0
    r2 = r2 >> 2
    if (r2 == 0) goto .Lzero_bss
.Lcopy_data:
    r3 = [r1++=4]
    [r0++=4] = r3
    r2 += -1
    if (r2 != 0) goto .Lcopy_data

.Lzero_bss:
    r0 = _sbss
    r1 = _ebss
    r2 = r1 - r0
    r2 = r2 >> 2
    if (r2 == 0) goto .Lcall_main
    r3 = 0
.Lzero_loop:
    [r0++=4] = r3
    r2 += -1
    if (r2 != 0) goto .Lzero_loop

.Lcall_main:
    call main
    r1 = 0x108800
    r0 = [r1+8]
    rets = r0
    r2 = [r1+4]
    sp = r2
    r3 = [r1+12]
    icfg = r3
    rts
