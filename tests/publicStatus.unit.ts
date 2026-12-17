import assert from 'node:assert/strict';
import {
  STATUS_WORDS,
  generateRandomStatusCode,
  hashStatusCodeSha256,
  isValidStatusCode,
  normalizeStatusCode,
} from '../src/services/statusWords';
import {
  PUBLIC_STATUS_DEFAULT_EXPIRY_DAYS,
  buildPublicStatusFirestoreFields,
  computePublicStatusExpiresAtIso,
  mapOrderStatusToPublicStatus,
} from '../src/services/publicStatus';

async function run() {
  // 1) Banco de palavras: exatamente 2.048 palavras únicas, 4-8 letras [a-z]
  assert.equal(STATUS_WORDS.length, 2048, 'Deve conter exatamente 2.048 palavras');
  const unique = new Set(STATUS_WORDS);
  assert.equal(unique.size, 2048, 'Não pode haver palavras repetidas');
  for (const w of STATUS_WORDS) {
    assert.match(w, /^[a-z]{4,8}$/, `Formato inválido na palavra: ${w}`);
  }

  // Sem pares com distância de Hamming 1 dentro do mesmo tamanho
  const byLen = new Map<number, string[]>();
  for (const w of STATUS_WORDS) {
    const arr = byLen.get(w.length) || [];
    for (const prev of arr) {
      let diff = 0;
      for (let i = 0; i < w.length; i++) {
        if (w[i] !== prev[i]) diff++;
      }
      assert.ok(diff > 1, `Par muito parecido encontrado: ${prev} / ${w}`);
    }
    arr.push(w);
    byLen.set(w.length, arr);
  }

  // 2) Normalização e validação
  assert.equal(
    normalizeStatusCode('  LÍMA -- Parafuso   NÚVEM  '),
    'lima-parafuso-nuvem'
  );
  assert.equal(isValidStatusCode('  LÍMA -- Parafuso   NÚVEM  '), true);
  assert.equal(isValidStatusCode('ab-parafuso-nuvem'), false);
  assert.equal(isValidStatusCode('lima-parafuso'), false);

  // 3) Sorteio criptográfico e SHA-256
  const generated = generateRandomStatusCode();
  assert.equal(isValidStatusCode(generated), true);
  const hash = await hashStatusCodeSha256(generated);
  assert.match(hash, /^[a-f0-9]{64}$/);

  // 4) Conversão de situações da OS
  assert.equal(mapOrderStatusToPublicStatus('Orçamento'), 'Em orçamento');
  assert.equal(mapOrderStatusToPublicStatus('Em Triagem'), 'Em análise');
  assert.equal(mapOrderStatusToPublicStatus('Aprovado'), 'Na fila');
  assert.equal(mapOrderStatusToPublicStatus('Aprovado / Fila'), 'Na fila');
  assert.equal(mapOrderStatusToPublicStatus('Aguardando Peça'), 'Aguardando peça');
  assert.equal(mapOrderStatusToPublicStatus('Em reparo'), 'Em reparo');
  assert.equal(mapOrderStatusToPublicStatus('Em Reparo SMD'), 'Em reparo');
  assert.equal(mapOrderStatusToPublicStatus('Pronto'), 'Pronto');
  assert.equal(mapOrderStatusToPublicStatus('Pronto Retirada'), 'Pronto');
  assert.equal(mapOrderStatusToPublicStatus('Entregue'), 'Entregue');
  assert.equal(mapOrderStatusToPublicStatus('Cancelado'), 'Cancelado');

  // 5) Expiração padrão de 120 dias e reset para null ao voltar para outra situação
  assert.equal(PUBLIC_STATUS_DEFAULT_EXPIRY_DAYS, 120);
  const fixedNow = Date.UTC(2026, 11, 16, 12, 0, 0);
  const deliveredIso = computePublicStatusExpiresAtIso('Entregue', undefined, fixedNow);
  assert.equal(
    deliveredIso,
    new Date(fixedNow + 120 * 86_400_000).toISOString()
  );
  const cancelledIso = computePublicStatusExpiresAtIso('Cancelado', 45, fixedNow);
  assert.equal(
    cancelledIso,
    new Date(fixedNow + 45 * 86_400_000).toISOString()
  );
  assert.equal(computePublicStatusExpiresAtIso('Em reparo', 120, fixedNow), null);
  assert.equal(computePublicStatusExpiresAtIso('Pronto', 120, fixedNow), null);

  // 6) Campos mínimos sem PII
  const fields = buildPublicStatusFirestoreFields({
    ownerUid: 'Gnii7EY56FeUfyE7919F3r4HHPu2',
    modelo: 'iPhone 13 Pro',
    situacao: 'Em reparo',
    expiraEmIso: null,
  });
  assert.deepEqual(Object.keys(fields).sort(), ['expiraEm', 'modelo', 'ownerUid', 'situacao']);

  console.log('ALL_UNIT_CHECKS_PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
