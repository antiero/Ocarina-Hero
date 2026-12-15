"""Offline checks for the single-preset RAM experiment. No USB access."""
import binascii
import struct
import zlib
from layout import START, END, SIZE, APP_END, TAIL, HEADER, BOOT, TARGETS
from release import digest, transform

VM = 0x33000
EEPROM = 0x3a000
# Use an interior page, away from partition boundaries and filesystem headers.
PAGE = VM + 0x3000
LIMITS = (100,100,100,10,10,4,10,100,9,50,24,100)


def validate_stock(stock, seed):
    if (len(stock) != SIZE or digest(stock[:32]) != HEADER or
            digest(stock[32:START]) != BOOT or digest(stock[START:END]) != TARGETS['restore'] or
            digest(stock[END:APP_END]) != TAIL):
        raise ValueError('Expected a verified full 0.77 backup')
    validate_directory(stock, seed)
    if stock[VM:EEPROM] != bytes([255]) * (EEPROM-VM):
        raise ValueError('VM is in use')


def validate_directory(image, seed):
    directory = transform(image[START:START+256], seed)
    for n, expected in enumerate(((b'app.bin',256,0x30000),(b'VM',VM,EEPROM-VM),
                                  (b'EEPROM',EEPROM,0x6000)),1):
        entry = directory[n*32:n*32+32]
        crc, _, address, size, _, _, _, name = struct.unpack('<HHIIBBH16s',entry)
        if crc != binascii.crc_hqx(entry[2:],0) or (name.split(b'\0',1)[0],address,size)!=expected:
            raise ValueError('Unexpected flash directory')


def check_before(image, stock, seed):
    validate_stock(stock,seed)
    if (len(image)!=SIZE or digest(image[START:END])!=TARGETS['install'] or
            image[:START]!=stock[:START] or image[END:]!=stock[END:]):
        raise ValueError('Device differs from expected 0.2.3 installation')
    validate_directory(image,seed)


def encode(values):
    if len(values)!=12 or any(type(v)!=int or not 0<=v<=limit for v,limit in zip(values,LIMITS)):
        raise ValueError('Invalid trial 2 preset')
    data = struct.pack('<4sI12B',b'OHs2',1,*values)
    return data + struct.pack('<I',zlib.crc32(data)) + bytes(4) + b'DONE'


def check_after(before, after, expected):
    record = encode(expected)
    if after != before[:PAGE]+record+before[PAGE+32:]:
        raise ValueError('Full flash comparison failed')
    values = list(after[PAGE+8:PAGE+20])
    if encode(values)!=after[PAGE:PAGE+32]:
        raise ValueError('Invalid preset readback')
    return values
