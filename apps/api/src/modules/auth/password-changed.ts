/** Mensaje y código del 401 cuando el token es anterior al último cambio de contraseña. */
export const PASSWORD_CHANGED_MESSAGE = 'Tu contraseña cambió. Vuelve a iniciar sesión.';
export const PASSWORD_CHANGED_CODE = 'password_changed';

/**
 * ¿El token se emitió antes del último cambio de contraseña? `iat` está en segundos y el cambio en
 * milisegundos: se compara contra el segundo del cambio para no rechazar el login que se hace en
 * ese mismo segundo. Sin cambio registrado no aplica; sin `iat` (no lo emitió esta API) se rechaza.
 */
export function tokenAnteriorAlCambio(iat: number | undefined, passwordChangedAt: Date | null | undefined): boolean {
  if (!passwordChangedAt) return false;
  if (typeof iat !== 'number' || !Number.isFinite(iat)) return true;
  return iat < Math.floor(passwordChangedAt.getTime() / 1000);
}
