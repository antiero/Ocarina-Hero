MEMORY
{
    app_code (rx) : ORIGIN = 0x00101600, LENGTH = 0x00005600
    ram0     (rw) : ORIGIN = 0x00106C00, LENGTH = 0x00001C00
}

ENTRY(_start)

/* UC03 MaskROM symbols (from fw-AD16N maskrom_stubs.ld) */
maskrom_versions = ABSOLUTE(0xfd4c);
wdt_clear = ABSOLUTE(0xfd50);
delay = ABSOLUTE(0xfd54);
nvram_set_boot_state = ABSOLUTE(0xfd58);
memmove = ABSOLUTE(0xfd5c);
memcpy = ABSOLUTE(0xfd5c);
strcmp = ABSOLUTE(0xfd60);
memset = ABSOLUTE(0xfd64);
IcuInitial = ABSOLUTE(0xfd68);
IcuWaitIdle = ABSOLUTE(0xfd20);
IcuPfetchRegion = ABSOLUTE(0xfd34);
flash_port_boot = ABSOLUTE(0xfd8c);
flash_poweron = ABSOLUTE(0xfd90);
mask_init = ABSOLUTE(0xfd94);
irq_init = ABSOLUTE(0xfd98);
local_irq_disable = ABSOLUTE(0xfd9c);
local_irq_enable = ABSOLUTE(0xfda0);
chip_crc16 = ABSOLUTE(0xfdd0);
CrcDecode = ABSOLUTE(0xfdd4);
doe = ABSOLUTE(0xfdd8);
irq_save = ABSOLUTE(0xfddc);
irq_resume = ABSOLUTE(0xfde0);
irq_enable = ABSOLUTE(0xfde4);
HWI_Install = ABSOLUTE(0xfde8);
HWI_Uninstall = ABSOLUTE(0xfdec);
bit_set_ie = ABSOLUTE(0xfdf0);
bit_clr_ie = ABSOLUTE(0xfdf4);
maskrom_update_jiffies = ABSOLUTE(0xfea4);
maskrom_set_jiffies = ABSOLUTE(0xfea8);
maskrom_get_jiffies = ABSOLUTE(0xfeac);
_MASK_MEM_BEGIN = ABSOLUTE(0x10a000);

SECTIONS
{
    .text : ALIGN(4)
    {
        KEEP(*(.start))
        *(.text .text.*)
        *(.rodata .rodata.*)
        . = ALIGN(4);
    } > app_code

    .ramcode : ALIGN(4)
    {
        _sramcode = .;
        _CLK_CODE_START = .;
        *(*.cache.L1 *.cache.L2)
        . = ALIGN(4);
        _CLK_CODE_END = .;
        _eramcode = .;
    } > ram0 AT > app_code

    _sramcode_load = LOADADDR(.ramcode);

    .data : ALIGN(4)
    {
        _sdata = .;
        *(.data .data.*)
        . = ALIGN(4);
        _edata = .;
    } > ram0 AT > app_code

    _sdata_load = LOADADDR(.data);
    ASSERT(_ebss <= 0x00107600, "RAM overlaps reserved stack space")

    .bss (NOLOAD) : ALIGN(4)
    {
        _sbss = .;
        *(.bss .bss.* .usb_descriptor .usb_config_var .usb_ep0_dma .usb_msd_dma .usb_hid_dma .usb_iso_dma)
        *(COMMON)
        . = ALIGN(4);
        _ebss = .;
    } > ram0
}
