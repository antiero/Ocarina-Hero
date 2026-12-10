MEMORY
{
    app_code (rx) : ORIGIN = 0x04000100, LENGTH = 0x00030000
    ram0     (rw) : ORIGIN = 0x00100100, LENGTH = 0x000099DC
}

ENTRY(_start)

/* uc03 MaskROM stubs */
wdt_clear = 0xfd50;
delay     = 0xfd54;
memcpy    = 0xfd5c;
memset    = 0xfd64;
maskrom_get_jiffies = 0xfeac;

SECTIONS
{
    .text : ALIGN(4)
    {
        KEEP(*(.start))
        *(.text .text.*)
        *(.rodata .rodata.*)
        . = ALIGN(4);
    } > app_code

    .data : ALIGN(4)
    {
        _sdata = .;
        *(.data .data.*)
        . = ALIGN(4);
        _edata = .;
    } > ram0 AT > app_code

    _sdata_load = LOADADDR(.data);

    .bss (NOLOAD) : ALIGN(4)
    {
        _sbss = .;
        *(.bss .bss.*)
        *(COMMON)
        . = ALIGN(4);
        _ebss = .;
    } > ram0
}
