// Upisuje oznaku verzije uz svaki js i css u index.html: node tools/version.js
// Oznaka je otisak sadržaja. Pregledač zato izmenjen fajl povuče odmah, a ostale uzima iz keša.
const { readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');

const root = join(__dirname, '..');
const page = join(root, 'index.html');

const mark = (file) => createHash('sha256').update(readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);
const stamp = (html) => html.replace(/(src|href)="((?:js|css)\/[^"?]+)(?:\?v=\w+)?"/g, (_, name, file) => `${name}="${file}?v=${mark(file)}"`);

if (require.main === module) writeFileSync(page, stamp(readFileSync(page, 'utf8')));

module.exports = { page, stamp };
