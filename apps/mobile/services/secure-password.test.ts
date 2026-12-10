import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { canGeneratePassword, generateSecurePassword } from './secure-password';
import { validatePassword } from './profile-validation';

const rand = (a: Uint32Array<ArrayBuffer>) => webcrypto.getRandomValues(a);

test('generateSecurePassword: siempre cumple las reglas del API y no repite', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const pw = generateSecurePassword(14, rand);
    assert.equal(pw.length, 14);
    assert.equal(validatePassword(pw), null, pw);
    assert.doesNotMatch(pw, /[0O1lI]/, 'sin caracteres ambiguos');
    seen.add(pw);
  }
  assert.equal(seen.size, 300);
});

test('generateSecurePassword: sin getRandomValues no genera (nunca Math.random)', () => {
  assert.throws(() => generateSecurePassword(14, null), /getRandomValues/);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try {
    assert.equal(canGeneratePassword(), false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'crypto', original);
  }
  assert.equal(canGeneratePassword(), true);
});

test('generateSecurePassword: descarta valores sesgados (rechazo por módulo)', () => {
  // Primero el máximo uint32: con el alfabeto de 24 minúsculas cae fuera del último múltiplo y se descarta.
  let calls = 0;
  const fake = (a: Uint32Array<ArrayBuffer>) => { a[0] = calls++ === 0 ? 0xffff_ffff : 0; return a; };
  const pw = generateSecurePassword(8, fake);
  assert.equal(pw.length, 8);
  assert.ok(calls > 8, 'el primer valor se descartó');
});

test('validatePassword: mismas reglas que el registro', () => {
  assert.equal(validatePassword('Nueva#2026x'), null);
  assert.match(validatePassword('Ab1!')!, /8 caracteres/);
  assert.match(validatePassword('sinmayus1!')!, /mayúscula/);
  assert.match(validatePassword('SINMINUS1!')!, /minúscula/);
  assert.match(validatePassword('SinDigito!')!, /dígito/);
  assert.match(validatePassword('SinSimbolo1')!, /símbolo/);
});
