// Generate private build inputs from the app's book and local HORI 0.77 image.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { HORI_BOOK } from '../../../src/lib/engine/hori-book.ts';

const [, , file, target] = process.argv;
const stock = readFileSync(file);
if (createHash('sha256').update(stock).digest('hex') !==
    '92720f3dc62bbc84ff67e3e451c4fd595257a5aebdf67884b4ad3081734831a0')
    throw Error('Expected the unpacked HORI 0.77 app.bin');
const list = (n, fn) => Array.from({length:n}, (_, i) => fn(i));
const masks = list(12, i => stock.readUInt16LE(0x2416a + 2*i));
if (HORI_BOOK.length !== 12 || new Set(masks).size !== 12) throw Error('Check pad map');
const songs = HORI_BOOK.map(({notes,bpm,title}) => {
    if (bpm !== 90 || notes.length > 9) throw Error(title);
    const events = notes.map(({midi,beats}) => {
        if (!Number.isInteger(beats*4) || beats <= 0 || beats > 4 ||
            !(midi === -1 || (midi >= 57 && midi <= 81))) throw Error(title);
        return '{'+[midi, beats*4]+'}';
    });
    return '  {'+events.join(',')+'}, // '+title;
});
writeFileSync(target, [
    'static const int filter[96]={'+list(96,i=>stock.readInt32LE(0x1eb8+4*i))+'};',
    'static const short sine[256]={'+list(256,i=>Math.round(3000*Math.sin(i*Math.PI/128)))+'};',
    'static const unsigned steps[25]={'+list(25,i=>Math.round(2**32*440*2**((i-12)/12)/32000))+'};',
    'static const unsigned short song_masks[12]={'+masks+'};',
    'static const struct Event {signed char note; unsigned char ticks;} songs[12][10]={',
    ...songs, '};',''
].join('\n'));
