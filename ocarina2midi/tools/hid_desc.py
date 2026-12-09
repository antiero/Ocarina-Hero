import sys
d = bytes.fromhex(sys.argv[1])
G = {0x0:'UsagePage',0x1:'LogMin',0x2:'LogMax',0x3:'PhysMin',0x4:'PhysMax',0x5:'UnitExp',0x6:'Unit',0x7:'ReportSize',0x8:'ReportID',0x9:'ReportCount'}
M = {0x8:'Input',0x9:'Output',0xb:'Feature',0xa:'Collection',0xc:'EndCollection'}
L = {0x0:'Usage',0x1:'UsageMin',0x2:'UsageMax'}
i=0; ind=0; rid=None; rsize=0; rcount=0; bits={}
while i < len(d):
    b=d[i]; size=[0,1,2,4][b&3]; typ=(b>>2)&3; tag=b>>4
    v=int.from_bytes(d[i+1:i+1+size],'little'); i+=1+size
    name={1:G,0:M,2:L}.get(typ,{}).get(tag,f'?{b:02x}')
    if name=='EndCollection': ind-=1
    extra=''
    if name=='ReportID': rid=v
    if name=='ReportSize': rsize=v
    if name=='ReportCount': rcount=v
    if name in('Input','Output','Feature'):
        key=(rid,name); bits[key]=bits.get(key,0)+rsize*rcount
        extra=f'   -> {rcount}x{rsize} bits ({"const" if v&1 else "data"},{"var" if v&2 else "array"})'
    print('  '*ind+f'{name} 0x{v:x}'+extra)
    if name=='Collection': ind+=1
print('\nReport sizes (bytes, excl. ID):')
for (r,k),n in bits.items(): print(f'  id={r} {k}: {n/8:g}')
