/**
 * Validación local de "Editar mis datos". Es un ESPEJO de `user-fields.schema.ts` del API: avisa
 * junto al campo antes de enviar, pero quien decide es el servidor (sus mensajes se muestran igual).
 */
export interface ProfileFieldErrors {
  name?: string;
  phone?: string;
}

const URL_LIKE = /https?:\/\/|www\./i;
const NAME_ALLOWED = /^[\p{L}\p{M} .'’-]+$/u;

export function validateProfile(name: string, phone: string): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  const n = name.trim();
  if (n.length < 2) errors.name = 'El nombre debe tener al menos 2 caracteres';
  else if (n.length > 120) errors.name = 'El nombre no puede pasar de 120 caracteres';
  else if (URL_LIKE.test(n)) errors.name = 'El nombre no puede contener enlaces';
  else if (!NAME_ALLOWED.test(n)) errors.name = "El nombre solo puede contener letras, espacios y los signos . ' -";
  if (!/^\d{10}$/.test(phone.trim())) errors.phone = 'El celular debe tener exactamente 10 dígitos';
  return errors;
}

/** Espejo de `passwordSchema` del API. Devuelve el primer incumplimiento, o null si es válida. */
export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (password.length > 200) return 'La contraseña no puede pasar de 200 caracteres';
  if (!/[a-z]/.test(password)) return 'La contraseña debe incluir al menos una minúscula';
  if (!/[A-Z]/.test(password)) return 'La contraseña debe incluir al menos una mayúscula';
  if (!/\d/.test(password)) return 'La contraseña debe incluir al menos un dígito';
  if (!/[^A-Za-z0-9]/.test(password)) return 'La contraseña debe incluir al menos un símbolo';
  return null;
}

/**
 * Texto legible de un cuerpo de error del API. Nest manda `{ message }`; el `ZodValidationPipe`
 * manda `{ formErrors, fieldErrors }` sin `message`. Devuelve null si no hay nada que mostrar.
 */
export function messageFromErrorBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { message?: unknown; formErrors?: unknown; fieldErrors?: unknown };
  const msg = Array.isArray(b.message) ? b.message.join(', ') : b.message;
  if (typeof msg === 'string' && msg) return msg;
  const parts: string[] = [];
  if (Array.isArray(b.formErrors)) parts.push(...b.formErrors.filter((x): x is string => typeof x === 'string'));
  if (b.fieldErrors && typeof b.fieldErrors === 'object') {
    for (const list of Object.values(b.fieldErrors)) {
      if (Array.isArray(list)) parts.push(...list.filter((x): x is string => typeof x === 'string'));
    }
  }
  return parts.length ? parts.join('. ') : null;
}
