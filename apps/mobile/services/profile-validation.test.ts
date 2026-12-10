import { test } from 'node:test';
import assert from 'node:assert/strict';
import { messageFromErrorBody, validateProfile } from './profile-validation';

test('validateProfile: acepta nombre con tildes/apóstrofo y celular de 10 dígitos', () => {
  assert.deepEqual(validateProfile('  José O’Neil-Pérez ', ' 3001112233 '), {});
});

test('validateProfile: rechaza lo mismo que el API', () => {
  assert.ok(validateProfile('A', '3001112233').name);
  assert.ok(validateProfile('Ana 2', '3001112233').name);
  assert.ok(validateProfile('Ana <b>', '3001112233').name);
  assert.ok(validateProfile('www.spam.com', '3001112233').name);
  assert.ok(validateProfile('a'.repeat(121), '3001112233').name);
  for (const phone of ['300111223', '30011122334', '300-111-2233', '']) {
    assert.equal(validateProfile('Ana', phone).phone, 'El celular debe tener exactamente 10 dígitos', phone);
  }
});

test('messageFromErrorBody: lee message, y si no hay, formErrors + fieldErrors de zod', () => {
  assert.equal(messageFromErrorBody({ message: 'No autorizado' }), 'No autorizado');
  assert.equal(messageFromErrorBody({ message: ['a', 'b'] }), 'a, b');
  assert.equal(
    messageFromErrorBody({ formErrors: ["Unrecognized key(s) in object: 'role'"], fieldErrors: { phone: ['El celular debe tener exactamente 10 dígitos'] } }),
    "Unrecognized key(s) in object: 'role'. El celular debe tener exactamente 10 dígitos",
  );
  assert.equal(messageFromErrorBody({ formErrors: [], fieldErrors: {} }), null);
  assert.equal(messageFromErrorBody(null), null);
});
