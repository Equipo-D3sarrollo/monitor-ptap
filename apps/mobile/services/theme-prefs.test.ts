import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leerPreferencia, OPCIONES_DE_TEMA, resolverTema, temaAlterno } from './theme-prefs';

const appJson = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));

test('tema: el oscuro es el predeterminado ante cualquier valor desconocido', () => {
  for (const raw of [null, undefined, '', 'azul', 'DARK']) {
    assert.equal(leerPreferencia(raw), 'oscuro');
  }
  assert.equal(leerPreferencia('claro'), 'claro');
  assert.equal(leerPreferencia('oscuro'), 'oscuro');
});

test('tema: «Según el sistema» se ofrece en todas las plataformas y la config nativa lo permite', () => {
  assert.deepEqual(OPCIONES_DE_TEMA.map((o) => o.id), ['oscuro', 'claro', 'sistema']);
  assert.equal(leerPreferencia('sistema'), 'sistema');
  // Con otro valor, Android responde siempre lo mismo a useColorScheme() y la opción no haría nada.
  assert.equal(appJson.expo.userInterfaceStyle, 'automatic');
});

test('tema: «Según el sistema» sigue al esquema; sin dato, oscuro', () => {
  assert.equal(resolverTema('sistema', 'light'), 'claro');
  assert.equal(resolverTema('sistema', 'dark'), 'oscuro');
  assert.equal(resolverTema('sistema', null), 'oscuro');
  assert.equal(resolverTema('claro', 'dark'), 'claro');
  assert.equal(resolverTema('oscuro', 'light'), 'oscuro');
});

test('tema: el botón alterna entre los dos temas', () => {
  assert.equal(temaAlterno('oscuro'), 'claro');
  assert.equal(temaAlterno('claro'), 'oscuro');
});
