ENTRY(_start)
SECTIONS {
    . = 0x101600;
    .text : { KEEP(*(.start)) *(.text*) }
}
