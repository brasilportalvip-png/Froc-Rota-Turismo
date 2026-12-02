import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

test('Página inicial tem a meta tag de verificação da Impact (Skyscanner) dentro do <head>', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /<meta name="impact-site-verification" value="25e75ab3-4efa-4891-9e12-acca8a966e3b" \/>/);
  assert.match(head, /google-site-verification/);
});
