    .section .text.ocarina_boot_return, "ax", @progbits
    .globl ocarina_boot_return
    .type ocarina_boot_return, @function
ocarina_boot_return:
    cli
    /* Host must verify the mapped boot image before launching this build.
       The existing bootloader entry initializes its own stack and RAM. */
    r0 = 0x03ff8000
    goto r0
    .size ocarina_boot_return, .-ocarina_boot_return
