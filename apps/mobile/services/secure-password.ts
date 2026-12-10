/**
 * Contraseña aleatoria para "Restablecer contraseña". Usa SOLO `crypto.getRandomValues` (Web Crypto,
 * presente en navegadores y en Hermes reciente). Si no existe, `canGeneratePassword()` da false y la
 * pantalla oculta el botón: nunca se cae a Math.random.
 *
 * Sin caracteres que se confunden al dictarla o copiarla a mano (0/O, 1/l/I).
 */
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!#$%&*+-=?@';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

type GetRandomValues = (array: Uint32Array<ArrayBuffer>) => unknown;

function systemRandom(): GetRandomValues | null {
  const c = (globalThis as { crypto?: { getRandomValues?: GetRandomValues } }).crypto;
  return typeof c?.getRandomValues === 'function' ? c.getRandomValues.bind(c) : null;
}

export function canGeneratePassword(): boolean {
  return systemRandom() !== null;
}

/** Entero uniforme en [0, n) sin sesgo de módulo (descarta lo que cae fuera del último múltiplo). */
function randomBelow(n: number, rand: GetRandomValues): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    rand(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/**
 * Una de cada clase (minúscula, mayúscula, dígito, símbolo) + el resto del alfabeto completo, y
 * barajado. Cumple siempre las reglas del API. `rand` es inyectable solo para los tests.
 */
export function generateSecurePassword(length = 14, rand: GetRandomValues | null = systemRandom()): string {
  if (!rand) throw new Error('crypto.getRandomValues no está disponible');
  const pick = (set: string) => set[randomBelow(set.length, rand)];
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < Math.max(length, 8)) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, rand);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
