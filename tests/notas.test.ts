import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularNota } from '../api/_lib/notas.ts';

test('Nota: média só das avaliações visíveis; sem avaliações fica "Novo" (0)', () => {
  assert.deepEqual(calcularNota([]), { ratingAvg: 0, reviewCount: 0 });
  assert.deepEqual(calcularNota([{ rating: 5 }, { rating: 4 }, { rating: 1, hidden: true }]), { ratingAvg: 4.5, reviewCount: 2 });
  assert.deepEqual(calcularNota([{ rating: 3 }, { rating: 'x' }, { rating: 9 }]), { ratingAvg: 3, reviewCount: 1 });
  assert.deepEqual(calcularNota([{ rating: 5 }, { rating: 4 }, { rating: 4 }]), { ratingAvg: 4.33, reviewCount: 3 });
});
