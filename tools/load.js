// Učitava skripte igre redom kojim ih učitava i index.html, ali bez pregledača.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="([^"?]+)/g)]
  .map((match) => match[1])
  .filter((file) => file.startsWith('js/questions/') || ['js/match.js', 'js/rules.js', 'js/session.js', 'js/garage.js', 'js/stats.js', 'js/levels.js', 'js/ranks.js', 'js/badges.js', 'js/tasks.js', 'js/store.js', 'js/challenge.js', 'js/account.js', 'js/sprites.js', 'js/season.js'].includes(file));

// Crteži rade i ovde, na platnu koje samo pamti piksele.
class ImageData {
  constructor(width, height) { this.data = new Uint8ClampedArray(width * height * 4); }
}
const document = {
  createElement: () => {
    const canvas = { getContext: () => ({ putImageData: (image) => { canvas.pixels = image.data; } }) };
    return canvas;
  },
};

const context = vm.createContext({ Intl, console, ImageData, document, setTimeout, clearTimeout, crypto, URLSearchParams });
for (const file of files) vm.runInContext(readFileSync(join(root, file), 'utf8'), context, { filename: file });

module.exports = vm.runInContext('({ QUESTIONS, Matcher, Rules, Session, Garage, Stats, Levels, Ranks, Badges, Tasks, Store, Account, Challenge, Sprites, Season })', context);
