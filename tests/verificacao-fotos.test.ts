import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const kyc = fs.readFileSync('src/components/IdentityVerification.tsx', 'utf8');
const app = fs.readFileSync('src/App.tsx', 'utf8');

test('Documento e selfie: dá para tirar foto OU escolher da galeria/computador', () => {
  assert.ok(kyc.includes('aria-hidden="true" /> Tirar foto'));
  assert.ok(kyc.includes('aria-hidden="true" /> Galeria / arquivo'));
  // um input com capture (câmera) e outro sem (galeria/arquivo) para cada foto
  assert.equal((kyc.match(/capture=\{f\.capture\}/g) || []).length, 1);
  assert.equal((kyc.match(/type="file"/g) || []).length, 2);
  assert.match(kyc, /e\.target\.value = ''/); // escolher a mesma foto de novo funciona
});

test('Celular com pouca memória: foto aberta já reduzida e cadastro não se perde', () => {
  assert.match(kyc, /createImageBitmap\(file, \{ resizeWidth: LADO_MAX/);
  assert.match(kyc, /sessionStorage\.setItem\(RASCUNHO/);
  assert.match(kyc, /apagarRascunhoIdentidade\(\)/);
  assert.match(kyc, /memória insuficiente/);
  assert.match(app, /searchParams\.set\('painel', 'anunciante'\)/);
  assert.match(app, /new URLSearchParams\(window\.location\.search\)\.get\('painel'\) === 'anunciante'/);
});
