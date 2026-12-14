#pragma once
/* UC03 SRAM playback only. SPI0 and port D as configured by uc03loader.
 * Never switch off the flash controller while executing from flash. */
#if !defined(RAM_PROBE) && !defined(SRAM_PLAYBACK)
#error Preset SPI requires RAM execution
#endif
#define SPI_REG(a) (*(volatile unsigned *)(a))
#define SPI_CONTROL SPI_REG(0xfd0a00)
#define SPI_BYTE SPI_REG(0xfd0a08)
static int spi_fault;

static void preset_select(int active) {
    if (active) SPI_REG(0xfd3304)&=~8u;
    else SPI_REG(0xfd3304)|=8u;
    delay(10);
}

static unsigned spi_byte(unsigned data) {
    if (spi_fault) return 0;
    if (data>255) SPI_CONTROL|=4096;
    else SPI_CONTROL&=~4096u;
    SPI_BYTE=data&255;
    for (unsigned n=0;n<10000;n++) {
        if (SPI_CONTROL & 32768) {
            SPI_CONTROL|=16384;
            return SPI_BYTE & 255;
        }
    }
    spi_fault=1;
    return 0;
}

static int preset_id(void) {
    preset_select(1);
    spi_byte(0x9f);
    unsigned id=spi_byte(511);
    id=(id<<8)|spi_byte(511);
    id=(id<<8)|spi_byte(511);
    preset_select(0);
    return !spi_fault && id==0x856013;
}

static int preset_init(void) {
    SPI_CONTROL=0;
    SPI_REG(0xfe0200)=0;
    SPI_REG(0xfd3308)|=15;
    SPI_REG(0xfd3314)=(SPI_REG(0xfd3314)&~15u)|6;
    SPI_REG(0xfd3318)&=~15u;
    SPI_REG(0xfd3d14)=(SPI_REG(0xfd3d14)&~15u)|8;
    SPI_REG(0xfd0a04)=8;
    preset_select(0);
    SPI_REG(0xfd3308)&=~9u;
    SPI_CONTROL=0x4021;
    preset_select(1);
    spi_byte(0xab);
    for (int i=0;i<3;i++) spi_byte(0);
    spi_byte(511);
    preset_select(0);
    delay(10000);
    return preset_id() && preset_id();
}

static void preset_address(unsigned cmd,unsigned slot) {
    preset_select(1);
    spi_byte(cmd);
    spi_byte(3);
    spi_byte(0x60+slot);
    spi_byte(0);
}

static int preset_read(unsigned slot,unsigned char *data) {
    if (slot>=16 || spi_fault) return 0;
    preset_address(3,slot);
    for (unsigned i=0;i<256;i++) data[i]=spi_byte(511);
    preset_select(0);
    wdt_clear();
    return !spi_fault;
}

static unsigned preset_status(void) {
    preset_select(1);
    spi_byte(5);
    unsigned status=spi_byte(511);
    preset_select(0);
    return status;
}

static int preset_program(unsigned slot,const unsigned char *data) {
#ifndef PERSISTENT_USB
    if (!slot) return 0;
#endif
    if (slot>=16 || !preset_id() || (preset_status()&3) || spi_fault) return 0;
    preset_select(1);
    spi_byte(6);
    preset_select(0);
    if ((preset_status()&3)!=2 || spi_fault) return 0;
    preset_address(2,slot);
    for (unsigned i=0;i<32;i++) spi_byte(data[i]);
    preset_select(0);
    for (unsigned n=0;n<4096;n++) {
        unsigned status=preset_status();
        if (spi_fault) return 0;
        if (!(status&1)) return !(status&2);
    }
    return 0;
}
