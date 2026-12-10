import { z } from 'zod';

/**
 * Reglas de los datos de una persona, compartidas por el registro público (`register.dto.ts`) y la
 * edición de los datos propios (`PATCH /api/users/me`). Una sola definición: si el registro acepta
 * un nombre que la edición rechaza (o al revés), alguien se queda con datos que no puede corregir.
 */

// El nombre no debe llevar URLs (los bots inyectan enlaces).
const URL_LIKE = /https?:\/\/|www\./i;
// Allowlist del nombre: SOLO letras (con tildes/ñ/ü vía \p{L}\p{M}), espacios y . ' - (apóstrofo
// recto o tipográfico). Rechaza dígitos y cualquier símbolo (< > " & { } [ ] ( ) / \ | @ etc.),
// cerrando inyección de HTML/atributos y XSS almacenado. Es una lista blanca, no negra.
const NAME_ALLOWED = /^[\p{L}\p{M} .'’-]+$/u;
// ...ni caracteres de control (charCode < 32) — se comprueba sin regex para no escribir bytes crudos.
function hasControlChars(v: string): boolean {
  for (let i = 0; i < v.length; i++) {
    if (v.charCodeAt(i) < 32) return true;
  }
  return false;
}

// Celular: EXACTAMENTE 10 dígitos (formato de celular en Colombia).
const PHONE_10 = /^\d{10}$/;

export const nameSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(120)
  .refine((v) => !URL_LIKE.test(v), 'El nombre no puede contener enlaces')
  .refine((v) => !hasControlChars(v), 'El nombre contiene caracteres no válidos')
  .refine((v) => NAME_ALLOWED.test(v), 'El nombre solo puede contener letras, espacios y los signos . \' -')
  // Se persiste en MAYÚSCULAS (aunque el usuario lo escriba en minúsculas). toUpperCase
  // respeta tildes/ñ (josé → JOSÉ). El transform corre DESPUÉS de las validaciones.
  .transform((v) => v.toUpperCase());

// Celular OBLIGATORIO y de EXACTAMENTE 10 dígitos: la aprobación manual del admin necesita un
// contacto real para verificar a la persona (no hay verificación por correo/SMS).
export const phoneSchema = z.string().trim().regex(PHONE_10, 'El celular debe tener exactamente 10 dígitos');

// Contraseña: la del registro y la que fija un admin al restablecerla. Sin trim: los espacios cuentan.
export const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(200)
  .refine((v) => /[a-z]/.test(v), 'La contraseña debe incluir al menos una minúscula')
  .refine((v) => /[A-Z]/.test(v), 'La contraseña debe incluir al menos una mayúscula')
  .refine((v) => /\d/.test(v), 'La contraseña debe incluir al menos un dígito')
  .refine((v) => /[^A-Za-z0-9]/.test(v), 'La contraseña debe incluir al menos un símbolo');
