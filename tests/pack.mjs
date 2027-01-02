// Runs on GitHub after minifying: puts the styles and scripts into the pages, so a page is one small download instead of six.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
const read = f => fs.readFileSync('_site/' + f, 'utf8').trim(), used = new Set(), take = f => { used.add(f); return read(f); };
for (const f of ['index.html', 'test.html']) {
  const s = read(f).replace(/\/\*.*?\*\//g, '').replace(/<link rel="stylesheet" href="([\w.]+)">/g, (_, x) => `<style>${take(x)}</style>`)
    .replace(/(?:<script src="[\w.]+"><\/script>\s*)+/g, m => `<script>${[...m.matchAll(/src="([\w.]+)"/g)].map(x => take(x[1])).join('\n').replace(/(?<=.)"use strict";/gs, '').replace(/<\/script/g, '<\\/script')}</script>\n`)
    .replace(/\n\s+</g, '\n<');
  if (/<script src|rel="stylesheet"/.test(s)) throw Error(f + ' still needs other files');
  fs.writeFileSync('_site/' + f, s); const size = gzipSync(s).length; console.log(f, size, 'bytes to download');
  if (f === 'index.html' && size > 16384) throw Error('The first page became too big: ' + size);
}
for (const f of used) fs.unlinkSync('_site/' + f);
