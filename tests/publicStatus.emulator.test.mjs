import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

const VALID_KEY = 'a'.repeat(64);
const MISSING_KEY = 'b'.repeat(64);
const EXPIRED_KEY = 'c'.repeat(64);
const FUTURE_KEY = 'd'.repeat(64);

async function run() {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const testEnv = await initializeTestEnvironment({
    projectId: 'microlab-rules-test',
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  try {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const ownerDb = testEnv.authenticatedContext('Gnii7EY56FeUfyE7919F3r4HHPu2').firestore();
    const otherDb = testEnv.authenticatedContext('OUTRO_UID').firestore();

    // 1) Escrita sem login -> deve falhar
    await assertFails(
      setDoc(doc(anonDb, 'public_status', VALID_KEY), {
        ownerUid: 'Gnii7EY56FeUfyE7919F3r4HHPu2',
        modelo: 'iPhone 13',
        situacao: 'Em orçamento',
        atualizadoEm: serverTimestamp(),
        expiraEm: null,
      })
    );

    // 2) Escrita por outra conta (OUTRO_UID) -> deve falhar
    await assertFails(
      setDoc(doc(otherDb, 'public_status', VALID_KEY), {
        ownerUid: 'OUTRO_UID',
        modelo: 'iPhone 13',
        situacao: 'Em orçamento',
        atualizadoEm: serverTimestamp(),
        expiraEm: null,
      })
    );

    // 3) Escrita por Gnii7EY56FeUfyE7919F3r4HHPu2 com campos válidos -> deve passar
    await assertSucceeds(
      setDoc(doc(ownerDb, 'public_status', VALID_KEY), {
        ownerUid: 'Gnii7EY56FeUfyE7919F3r4HHPu2',
        modelo: 'iPhone 13',
        situacao: 'Em reparo',
        atualizadoEm: serverTimestamp(),
        expiraEm: null,
      })
    );

    // 4) Leitura pública por código certo (expiraEm == null) -> deve passar
    const snap = await assertSucceeds(getDoc(doc(anonDb, 'public_status', VALID_KEY)));
    assert.equal(snap.exists(), true);
    assert.equal(snap.data()?.situacao, 'Em reparo');

    // 5) Leitura pública por código errado / inexistente -> deve falhar (PERMISSION_DENIED)
    await assertFails(getDoc(doc(anonDb, 'public_status', MISSING_KEY)));

    // 6) Tentativa de listar a coleção public_status -> deve falhar
    await assertFails(getDocs(collection(anonDb, 'public_status')));
    await assertFails(getDocs(collection(ownerDb, 'public_status')));

    // 7) Código vencido (expiraEm no passado) -> leitura pública deve falhar
    const pastTs = Timestamp.fromMillis(Date.now() - 60_000);
    await assertSucceeds(
      setDoc(doc(ownerDb, 'public_status', EXPIRED_KEY), {
        ownerUid: 'Gnii7EY56FeUfyE7919F3r4HHPu2',
        modelo: 'MacBook Air',
        situacao: 'Entregue',
        atualizadoEm: serverTimestamp(),
        expiraEm: pastTs,
      })
    );
    await assertFails(getDoc(doc(anonDb, 'public_status', EXPIRED_KEY)));

    // 8) Código entregue ainda dentro do prazo (120 dias) -> leitura pública deve passar
    const futureTs = Timestamp.fromMillis(Date.now() + 120 * 86_400_000);
    await assertSucceeds(
      setDoc(doc(ownerDb, 'public_status', FUTURE_KEY), {
        ownerUid: 'Gnii7EY56FeUfyE7919F3r4HHPu2',
        modelo: 'Galaxy S23',
        situacao: 'Entregue',
        atualizadoEm: serverTimestamp(),
        expiraEm: futureTs,
      })
    );
    await assertSucceeds(getDoc(doc(anonDb, 'public_status', FUTURE_KEY)));

    // 9) OS volta de Entregue para Em reparo -> expiraEm volta a null
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'public_status', FUTURE_KEY), {
        situacao: 'Em reparo',
        atualizadoEm: serverTimestamp(),
        expiraEm: null,
      })
    );

    // 10) Outra conta não consegue atualizar ou excluir documento existente de Gnii7EY56FeUfyE7919F3r4HHPu2
    await assertFails(
      updateDoc(doc(otherDb, 'public_status', VALID_KEY), {
        situacao: 'Pronto',
        atualizadoEm: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(otherDb, 'public_status', VALID_KEY)));

    // 11) Gnii7EY56FeUfyE7919F3r4HHPu2 consegue excluir documento público ao excluir OS
    await assertSucceeds(deleteDoc(doc(ownerDb, 'public_status', VALID_KEY)));

    // 12) Regras existentes não foram afrouxadas (/usuarios/{uid}/reg/{docId})
    await assertFails(getDocs(collection(anonDb, 'usuarios', 'Gnii7EY56FeUfyE7919F3r4HHPu2', 'reg')));
    await assertFails(getDocs(collection(otherDb, 'usuarios', 'Gnii7EY56FeUfyE7919F3r4HHPu2', 'reg')));

    console.log('ALL_EMULATOR_RULES_TESTS_PASSED');
  } finally {
    await testEnv.cleanup();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
