const fs = require('node:fs');
const path = require('node:path');
const assets = [
  'index.html', 'pretest.html', 'art-bank.js', 'arcade.css', 'clone-puzzle.js',
  'firebase-online.js', 'firebase-sdk.js', 'paw-cipher.js', 'supporter.js', 'boutique.mjs', 'signal-grid.mjs', 'manifest.json', 'pretest-manifest.json',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'sw.js', 'Firebase-LICENSE.txt'
];
const site = path.join(__dirname, 'site');
fs.mkdirSync(site, { recursive: true });
for (const entry of fs.readdirSync(site, { withFileTypes: true })) {
  if (!entry.isFile() || !assets.includes(entry.name)) throw new Error('Unexpected Hosting file: ' + entry.name);
}
for (const name of assets) fs.copyFileSync(path.join(__dirname, name), path.join(site, name));
console.log('Prepared ' + assets.length + ' public files.');
