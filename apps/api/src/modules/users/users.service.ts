import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Role, UserSummary } from '@ptap/shared';
import { AuditLogService } from '../../infrastructure/audit/audit-log.service';
import { PasswordHashingService } from '../auth/password-hashing.service';
import { UsersRepository, type UserListFilter, type UserListResult } from './users.repository';

/** Quién ejecuta la acción (del JWT + IP), para la trazabilidad. */
export interface AdminActor {
  userId: string | null;
  userEmail: string | null;
  role: string | null;
  ip: string | null;
}

/**
 * Administración de usuarios (solo Admin — matriz oficial: "Crear, editar y eliminar
 * usuarios" y "Asignar roles a los usuarios" son exclusivas del Administrador).
 *
 * Guard rails deliberados (los administradores son MUTUAMENTE intocables):
 *  1. Nadie puede cambiar su PROPIO rol ni desactivarse a sí mismo (evita dejarse fuera).
 *  2. Ningún admin puede cambiar el rol NI desactivar a OTRO admin. Los administradores no se
 *     eliminan entre sí desde la app: un admin comprometido no puede desmantelar al resto, y
 *     nadie pierde el acceso por un clic ajeno. La membresía de admin se gestiona fuera de la
 *     app (scripts/seed-admin-user.ts o la BD) — es una decisión de seguridad, no una omisión.
 *  SÍ se permite PROMOVER a admin (el objetivo aún no es admin), solo se bloquea actuar sobre
 *  uno ya existente.
 *
 * Todo cambio queda auditado con quién, a quién y de qué → a qué.
 */
@Injectable()
export class UsersService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(AuditLogService) private readonly auditLog: AuditLogService,
    @Inject(PasswordHashingService) private readonly passwordHashing: PasswordHashingService,
  ) {}

  async list(filter: UserListFilter = {}): Promise<UserListResult> {
    return this.users.list(filter);
  }

  async changeRole(targetId: string, role: Role, actor: AdminActor): Promise<UserSummary> {
    const target = await this.requireUser(targetId);

    // Aprobar-primero: no se cambia el rol de una cuenta que aún no está aprobada/activa. Evita
    // el callejón sin salida de promover una cuenta PENDIENTE a admin (quedaría admin+inactiva y,
    // por la regla de "admins intocables", ni se podría aprobar ni degradar desde la app).
    if (!target.isActive) {
      throw new BadRequestException(
        'Aprueba (activa) la cuenta antes de asignarle un rol. Primero "Aprobar", luego "Cambiar rol".',
      );
    }

    if (actor.userId === targetId) {
      throw new BadRequestException('No puedes cambiar tu propio rol (evita perder el acceso de administrador).');
    }
    // Los admins son mutuamente intocables: no se puede degradar a otro administrador.
    if (target.role === 'admin') {
      throw new ForbiddenException(
        'No puedes cambiar el rol de otro administrador. La gestión de administradores se hace fuera de la app.',
      );
    }
    if (target.role === role) return target; // no-op: no ensucia la auditoría

    await this.users.updateRole(targetId, role);
    await this.auditLog.record({
      eventType: 'user.role_changed',
      userId: actor.userId,
      userEmail: actor.userEmail,
      role: actor.role,
      ip: actor.ip,
      method: 'PATCH',
      path: `/api/users/${targetId}/role`,
      statusCode: 200,
      detail: { targetUserId: targetId, targetEmail: target.email, from: target.role, to: role },
    });

    return { ...target, role };
  }

  async changeActive(targetId: string, isActive: boolean, actor: AdminActor): Promise<UserSummary> {
    const target = await this.requireUser(targetId);

    if (actor.userId === targetId) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta.');
    }
    // Los admins son mutuamente intocables: no se puede desactivar a otro administrador.
    if (!isActive && target.role === 'admin') {
      throw new ForbiddenException(
        'No puedes desactivar a otro administrador. La gestión de administradores se hace fuera de la app.',
      );
    }
    // Nudo anti-bot: solo se exige el correo verificado si HAY un canal de verificación activo
    // (REQUIRE_EMAIL_VERIFICATION=true). Sin canal (hoy: sin SMTP/SMS) esta barrera dejaría a
    // TODAS las cuentas imposibles de activar, así que el filtro pasa a ser la aprobación MANUAL
    // del admin. Cuando se conecte SMTP/SMS, activar el flag reactiva la exigencia.
    if (isActive && !target.emailVerified && process.env.REQUIRE_EMAIL_VERIFICATION === 'true') {
      throw new BadRequestException(
        'No puedes activar esta cuenta: el correo aún no ha sido verificado por el usuario.',
      );
    }
    if (target.isActive === isActive) return target;

    await this.users.setActive(targetId, isActive);
    await this.auditLog.record({
      eventType: 'user.active_changed',
      userId: actor.userId,
      userEmail: actor.userEmail,
      role: actor.role,
      ip: actor.ip,
      method: 'PATCH',
      path: `/api/users/${targetId}/active`,
      statusCode: 200,
      detail: { targetUserId: targetId, targetEmail: target.email, from: target.isActive, to: isActive },
    });

    return { ...target, isActive };
  }

  /**
   * El admin fija una contraseña nueva a quien la olvidó (no hay correo de recuperación). Solo sobre
   * cuentas civil u operador: jefe y admin quedan fuera para que una sesión de admin robada no
   * pueda apoderarse de las cuentas con más permisos. Tampoco la propia (para eso está el login).
   * La auditoría NUNCA lleva la contraseña ni el hash.
   */
  async resetPassword(targetId: string, password: string, actor: AdminActor): Promise<UserSummary> {
    const target = await this.requireUser(targetId);
    if (actor.userId === targetId) {
      throw new BadRequestException('No puedes restablecer tu propia contraseña desde aquí.');
    }
    if (target.role !== 'civil' && target.role !== 'operador') {
      throw new ForbiddenException('Solo se puede restablecer la contraseña de cuentas civil u operador.');
    }

    const { passwordHash, pepperVersion } = await this.passwordHashing.hashPassword(password);
    await this.users.updatePassword(targetId, passwordHash, pepperVersion);
    await this.auditLog.record({
      eventType: 'user.password_reset',
      userId: actor.userId,
      userEmail: actor.userEmail,
      role: actor.role,
      ip: actor.ip,
      method: 'PATCH',
      path: `/api/users/${targetId}/password`,
      statusCode: 200,
      detail: { targetUserId: targetId, targetEmail: target.email, targetRole: target.role },
    });
    return target;
  }

  /** Los datos de quien llama (`GET /api/users/me`). El id sale SIEMPRE del JWT. */
  async getMe(actor: AdminActor): Promise<UserSummary> {
    return this.requireUser(this.selfId(actor));
  }

  /**
   * Nombre y celular PROPIOS (`PATCH /api/users/me`). Cualquier rol puede hacerlo: son sus datos de
   * contacto, no permisos. El id sale del JWT, nunca del body (que además es `.strict()`).
   * Sin cambios no escribe ni audita; con cambios, la auditoría lleva solo lo que cambió.
   */
  async updateMe(actor: AdminActor, profile: { name: string; phone: string }): Promise<UserSummary> {
    const id = this.selfId(actor);
    const current = await this.requireUser(id);

    const from: Partial<Record<'name' | 'phone', string | null>> = {};
    const to: Partial<Record<'name' | 'phone', string>> = {};
    if (current.name !== profile.name) {
      from.name = current.name;
      to.name = profile.name;
    }
    if (current.phone !== profile.phone) {
      from.phone = current.phone;
      to.phone = profile.phone;
    }
    if (Object.keys(to).length === 0) return current; // no-op: no ensucia la auditoría

    await this.users.updateProfile(id, profile);
    await this.auditLog.record({
      eventType: 'user.profile_updated',
      userId: actor.userId,
      userEmail: actor.userEmail,
      role: actor.role,
      ip: actor.ip,
      method: 'PATCH',
      path: '/api/users/me',
      statusCode: 200,
      detail: { targetUserId: id, from, to },
    });

    return { ...current, ...profile };
  }

  /** El guard ya exige el JWT; esto solo protege de un controlador mal cableado. */
  private selfId(actor: AdminActor): string {
    if (!actor.userId) throw new UnauthorizedException('Falta autenticación');
    return actor.userId;
  }

  private async requireUser(id: string): Promise<UserSummary> {
    const user = await this.users.findSummaryById(id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }
}
