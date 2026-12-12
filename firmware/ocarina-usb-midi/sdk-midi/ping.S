    .section .start, "ax", @progbits
    .globl _start
_start:
    r1 = 0x108800
    r2 = 0x4f434452
    [r1+0] = r2
    r2 = 1
    [r1+20] = r2
    rts
