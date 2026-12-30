// Pred objavu, posle novog reda u IZMENE.md: node tools/version.js
// U index.html upisuje broj verzije sa vrha tog spiska i oznaku uz svaki js i css.
// Oznaka je otisak sadržaja. Pregledač zato izmenjen fajl povuče odmah, a ostale uzima iz keša.
const { readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');

const root = join(__dirname, '..');
const page = join(root, 'index.html');

const mark = (file) => createHash('sha256').update(readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);
const number = () => readFileSync(join(root, 'IZMENE.md'), 'utf8').match(/^- \*\*(\d+\.\d+)\*\* /m)[1];
const stamp = (html) => html.replace(/(id="version"[^>]*>)[^<]*/, (_, tag) => `${tag}v${number()}`).replace(/(src|href)="((?:js|css)\/[^"?]+)(?:\?v=\w+)?"/g, (_, name, file) => `${name}="${file}?v=${mark(file)}"`);

if (require.main === module) writeFileSync(page, stamp(readFileSync(page, 'utf8')));

module.exports = { page, stamp };
