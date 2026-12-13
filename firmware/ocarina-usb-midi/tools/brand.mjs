// From the repo root, run node firmware/ocarina-usb-midi/tools/brand.mjs with Playwright Chromium installed.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const root = 'firmware/ocarina-usb-midi/desktop';
const source = readFileSync('src/lib/ui/Ocarina.svelte','utf8');
const paths = source.slice(source.indexOf('<defs>'),source.indexOf('{#each PADS_GEOM'))
    .replaceAll('{uid}', 'hero').replace('class:mouth-playing={playing}', '').replace('data-mouthpiece','').replaceAll('\t','  ');
const holes = [...source.matchAll(/cx: (\d+), cy: (\d+), r: ([\d.]+)/g)].slice(0,10);
if (holes.length !== 10 || !paths.includes('hero-body')) throw Error('Review the ocarina geometry');
const instrument = small => paths + holes.map(([,x,y,r], i) =>
    small && [3,4,6].includes(i) ? '' :
    `<circle cx="${x}" cy="${y}" r="${(r*0.83).toFixed(1)}" fill="#071539" stroke="#91b5ff" stroke-width="0.7"/>`
).join('\n');
function artwork(small) {
    const inset = small ? 0 : 10;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" width="1024" height="1024">
<title>Ocarina Hero</title>
<defs>
  <radialGradient id="bronze" cy="0" r="1">
    <stop stop-color="#51391a"/><stop offset="1" stop-color="#100b05"/>
  </radialGradient>
  <linearGradient id="gold" x2="0" y2="1">
    <stop stop-color="#f3d27a"/><stop offset="1" stop-color="#986a22"/>
  </linearGradient>
</defs>
<rect x="${inset}" y="${inset}" width="${140-inset*2}" height="${140-inset*2}" rx="27" fill="url(#bronze)"/>
${small ? '' : '<rect x="14" y="14" width="112" height="112" rx="24" fill="none" stroke="url(#gold)" stroke-width="1.4"/>'}
<g transform="translate(70 73) rotate(-17) scale(${small ? 1.04 : 0.84}) translate(-70 -38)">
${instrument(small)}
</g></svg>\n`.replace(/[ \t]+$/gm,'');
}
const favicon = artwork(true);
writeFileSync('static/favicon.svg',favicon);
const browser = await chromium.launch();
try {
    const page = await browser.newPage();
    const font = readFileSync('node_modules/@fontsource/cinzel/files/cinzel-latin-800-normal.woff2').toString('base64');
    for (const [path,size,small] of [[root+'/ocarina.png',1024,false],['static/apple-touch-icon.png',180,true],['static/favicon.png',32,true]]) {
        await page.setContent('<style>body{margin:0}svg{display:block;width:'+size+'px;height:'+size+'px}</style>'+ (small ? favicon : artwork(false)));
        await page.locator('svg').screenshot({path,omitBackground:true});
    }
    await page.setContent(`<style>@font-face{font-family:Cinzel;src:url(data:font/woff2;base64,${font})}
        span{display:inline-block;font:80px/1.25 Cinzel;letter-spacing:.12em;color:#f3d27a}</style><span>OCARINA HERO</span>`);
    await page.evaluate(()=>document.fonts.ready);
    await page.locator('span').screenshot({path:root+'/wordmark.png',omitBackground:true});
} finally { await browser.close(); }
