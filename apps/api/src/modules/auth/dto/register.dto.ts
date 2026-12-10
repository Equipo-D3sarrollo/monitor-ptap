import { z } from 'zod';
import { loadMapping } from '../../../infrastructure/connectivity/mapping/opc-mapping.loader';
import { nameSchema, phoneSchema } from '../../../infrastructure/validation/user-fields.schema';

/**
 * Registro público. `.strict()` es una decisión de SEGURIDAD, no de estilo: si el cliente
 * manda `role` (o cualquier campo NO declarado), la request se RECHAZA con 400 en vez de
 * ignorarlo en silencio. El rol lo fija el servidor siempre en 'civil' (AuthService.register)
 * — la matriz oficial reserva la asignación de roles al Administrador.
 *
 * Las validaciones de abajo son la primera barrera anti-basura/anti-bot (la segunda es la
 * verificación por correo, la tercera la aprobación del admin). Todas devuelven mensajes claros.
 */

/** Plantas REALES (slugs del mapping) — validar pertenencia, no solo formato. Cacheado. */
let knownPlantIds: Set<string> | null = null;
function isKnownPlant(slug: string): boolean {
  if (!knownPlantIds) {
    knownPlantIds = new Set(loadMapping().plants.map((p) => p.plantId));
  }
  return knownPlantIds.has(slug);
}

/**
 * Denylist corta de dominios de correo desechables (no exhaustiva — es un filtro, no un muro).
 * Se puede desactivar con REGISTER_BLOCK_DISPOSABLE=false. Ampliable sin tocar código si algún día
 * se externaliza a config.
 */
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.info', 'guerrillamail.net',
  'guerrillamail.org', 'guerrillamail.biz', 'sharklasers.com', 'grr.la', 'spam4.me',
  '10minutemail.com', '10minutemail.net', '20minutemail.com', 'tempmail.com', 'temp-mail.org',
  'tempmail.net', 'tempr.email', 'tempmailo.com', 'throwawaymail.com', 'throwaway.email',
  'yopmail.com', 'yopmail.net', 'yopmail.fr', 'getnada.com', 'nada.email', 'trashmail.com',
  'trashmail.de', 'maildrop.cc', 'dispostable.com', 'fakeinbox.com', 'mailnesia.com',
  'mohmal.com', 'emailondeck.com', 'mailcatch.com', 'moakt.com', 'inboxkitten.com',
  'mytemp.email', 'tempinbox.com', 'discard.email', 'wegwerfmail.de', 'einrot.com',
  'fakemailgenerator.com', 'mailtemp.net', 'burnermail.io', 'anonaddy.com', 'mailsac.com',
]);
function isDisposableEmail(email: string): boolean {
  if (process.env.REGISTER_BLOCK_DISPOSABLE === 'false') return false;
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

export const registerSchema = z
  .object({
    // Nombre y celular: mismas reglas que la edición de datos propios (user-fields.schema).
    name: nameSchema,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Correo con formato inválido')
      .max(255)
      .refine((v) => !isDisposableEmail(v), 'No se permiten correos temporales/desechables'),
    phone: phoneSchema,
    plant: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9_-]+$/, 'Planta con formato inválido')
      .refine(isKnownPlant, 'Planta desconocida'),
    password: z
      .string()
      .min(8, 'La contraseña debe tener al menos 8 caracteres')
      .max(200)
      .refine((v) => /[a-z]/.test(v), 'La contraseña debe incluir al menos una minúscula')
      .refine((v) => /[A-Z]/.test(v), 'La contraseña debe incluir al menos una mayúscula')
      .refine((v) => /\d/.test(v), 'La contraseña debe incluir al menos un dígito')
      .refine((v) => /[^A-Za-z0-9]/.test(v), 'La contraseña debe incluir al menos un símbolo'),
    // Honeypot anti-bot: campo que un humano nunca ve ni llena. Si llega con contenido, es un bot.
    // Declarado (para que `.strict()` no lo rechace) pero DEBE ir vacío/ausente.
    website: z.string().max(0, 'Solicitud rechazada').optional(),
  })
  .strict();

export type RegisterDto = z.infer<typeof registerSchema>;
