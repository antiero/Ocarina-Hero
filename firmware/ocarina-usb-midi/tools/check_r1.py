#!/usr/bin/env python3
"""Flag known r1-incompatible instructions inside ELF function symbols.
This is a static screen using the local ISA reference, not hardware proof.
"""
import argparse
import json
import os
from pathlib import Path
import sys

scratch=Path(os.environ.get('OCARINA_SCRATCH',Path(__file__).resolve().parents[1]/'toolchain'))
if not (scratch/'pi32v2-isa').is_dir(): raise SystemExit('pi32v2-isa not found under %s; set OCARINA_SCRATCH (see README)'%scratch)
reference=scratch/'pi32v2-isa'
sys.path.insert(0,str(reference))
from pi32v2isa import elf, table
from pi32v2isa.objdump import decoder_for

def inspect(path):
    tab=table.load(reference/'isa/pi32v2.toml')
    by_id={i.id:i for i in tab.insns}
    decoder=decoder_for(tab)
    obj=elf.read(Path(path).read_bytes())
    findings=[];unknown=[];seen=set()
    for symbol in obj.symbols:
        if symbol.type!=elf.STT_FUNC or not symbol.size or not 0<symbol.shndx<len(obj.sections):continue
        section=obj.sections[symbol.shndx]
        if not section.flags & elf.SHF_EXECINSTR:continue
        pos=symbol.value-section.addr;end=pos+symbol.size
        while pos<end:
            item=decoder.decode(section.data,pos)
            if not item:
                unknown.append({'function':symbol.name,'address':hex(section.addr+pos)})
                pos+=2;continue
            insn,fields,size,text=item
            # Parallel twins sometimes inherit no CPU metadata; consult base.
            base=by_id.get(insn.id.removesuffix('.p'),insn)
            if 'r1' in insn.absent_on or 'r1' in base.absent_on:
                key=section.addr+pos
                if key not in seen:
                    findings.append({'function':symbol.name,'address':hex(key),'instruction':text,'id':insn.id})
                    seen.add(key)
            pos+=size
    return {'file':str(path),'known_incompatible':findings,'undecoded_count':len(unknown),'note':'Function-symbol linear scan; jump tables and indirect calls require review.'}

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('elf');args=parser.parse_args()
    print(json.dumps(inspect(args.elf),indent=2))
if __name__=='__main__':main()
