// Rotina diária: aviso de vencimento certo para quem desligou a cobrança automática.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('aviso diz "vence" quando a cobrança automática foi cancelada', () => {
  const src = ler('api/_lib/agent-jobs.ts');
  assert.match(src, /renovaSozinho \? 'Seu plano renova em breve' : 'Seu plano vence em breve'/);
  assert.match(src, /sd\.status === 'active' && sd\.autoRenew !== false/);
});
