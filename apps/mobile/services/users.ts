import type { Role, UserSummary } from '@ptap/shared';
import { getJson, patchJson } from './api';

export type { UserSummary };

/**
 * Administración de usuarios (solo Admin). El backend exige los permisos `manage_users` /
 * `assign_roles`: si otro rol llama a esto, responde 403 y aquí se propaga el mensaje.
 */

/** Criterios de búsqueda. Se resuelven en el SERVIDOR (SQL), no filtrando en memoria. */
export interface UserFilter {
  /** Coincidencia parcial contra nombre, correo o teléfono. */
  search?: string;
  role?: Role;
  /** `false` = pendientes de aprobación. */
  isActive?: boolean;
  /** Paginación (base 1). Sin page/limit, el backend devuelve todo (compatibilidad). */
  page?: number;
  limit?: number;
}

export interface UserListPage {
  users: UserSummary[];
  total: number;
}

export async function fetchUsers(filter: UserFilter = {}): Promise<UserListPage> {
  const params = new URLSearchParams();
  if (filter.search?.trim()) params.set('search', filter.search.trim());
  if (filter.role) params.set('role', filter.role);
  if (filter.isActive !== undefined) params.set('isActive', String(filter.isActive));
  if (filter.page !== undefined) params.set('page', String(filter.page));
  if (filter.limit !== undefined) params.set('limit', String(filter.limit));

  const qs = params.toString();
  const body = await getJson<{ users: UserSummary[]; total: number }>(`/api/users${qs ? `?${qs}` : ''}`);
  return { users: body.users, total: body.total };
}

/** Eleva o degrada a un usuario. El backend audita el cambio (quién, a quién, de qué a qué). */
export async function updateUserRole(id: string, role: Role): Promise<UserSummary> {
  return patchJson<UserSummary>(`/api/users/${id}/role`, { role });
}

/** Mi propia cuenta (cualquier rol). Trae el celular, que el token no lleva. */
export async function fetchMe(): Promise<UserSummary> {
  return getJson<UserSummary>('/api/users/me');
}

/** Edito MI nombre y celular. El id lo pone el servidor desde el token. */
export async function updateMe(profile: { name: string; phone: string }): Promise<UserSummary> {
  return patchJson<UserSummary>('/api/users/me', { name: profile.name.trim(), phone: profile.phone.trim() });
}

/** El admin fija una contraseña nueva (solo civil u operador; el backend lo exige). */
export async function resetUserPassword(id: string, password: string): Promise<UserSummary> {
  return patchJson<UserSummary>(`/api/users/${id}/password`, { password });
}

/** Activa/desactiva una cuenta (un usuario inactivo no puede iniciar sesión). */
export async function setUserActive(id: string, isActive: boolean): Promise<UserSummary> {
  return patchJson<UserSummary>(`/api/users/${id}/active`, { isActive });
}
