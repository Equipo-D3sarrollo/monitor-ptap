import { Body, Controller, Get, Inject, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import type { Role, UserSummary } from '@ptap/shared';
import { ZodValidationPipe } from '../../infrastructure/validation/zod-validation.pipe';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import {
  listUsersQuerySchema,
  resetPasswordSchema,
  updateActiveSchema,
  updateMeSchema,
  updateRoleSchema,
  type ListUsersQueryDto,
  type ResetPasswordDto,
  type UpdateActiveDto,
  type UpdateMeDto,
  type UpdateRoleDto,
} from './user.dto';
import { UsersService, type AdminActor } from './users.service';

/**
 * Administración de usuarios. Reservada al Administrador por la matriz oficial (salvo `me`, los
 * datos propios de cualquier usuario autenticado), expresada
 * con los permisos granulares de @ptap/shared: `manage_users` (ver/activar) y `assign_roles`
 * (cambiar rol). Ningún otro rol los tiene → civil/operador/jefe reciben 403.
 * Los accesos (permitidos y denegados) los audita AuditMiddleware; los cambios de rol/estado
 * los audita UsersService con el detalle from→to.
 */
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class UsersController {
  constructor(@Inject(UsersService) private readonly usersService: UsersService) {}

  /**
   * `GET /api/users?search=ana&role=civil&isActive=false`. El filtro se resuelve en SQL, no en
   * el cliente: así el navegador nunca recibe los correos/teléfonos que el filtro excluye.
   * `?isActive=false` es la vista de "pendientes de aprobación".
   */
  @Get()
  @RequirePermission('manage_users')
  async list(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQueryDto): Promise<{
    users: UserSummary[];
    total: number;
    page?: number;
    limit?: number;
  }> {
    const { users, total } = await this.usersService.list({
      search: query.search,
      role: query.role as Role | undefined,
      isActive: query.isActive === undefined ? undefined : query.isActive === 'true',
      // Solo se agregan si vienen en la query — así una llamada sin paginar produce el mismo
      // filtro de siempre (compatibilidad con quien ya dependía de esa forma exacta).
      ...(query.page !== undefined ? { page: query.page } : {}),
      ...(query.limit !== undefined ? { limit: query.limit } : {}),
    });
    return { users, total, page: query.page, limit: query.limit };
  }

  /**
   * Los datos PROPIOS de quien llama. Sin `@RequirePermission`: cualquier usuario autenticado y
   * activo (JwtAuthGuard relee la cuenta en cada petición). El id sale siempre del JWT.
   * Van ANTES de las rutas `:id/...` para que `me` nunca se lea como un id.
   */
  @Get('me')
  async getMe(@Req() request: AuthenticatedRequest): Promise<UserSummary> {
    return this.usersService.getMe(actorOf(request));
  }

  @Patch('me')
  async updateMe(
    @Body(new ZodValidationPipe(updateMeSchema)) dto: UpdateMeDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<UserSummary> {
    return this.usersService.updateMe(actorOf(request), dto);
  }

  @Patch(':id/role')
  @RequirePermission('assign_roles')
  async changeRole(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateRoleSchema)) dto: UpdateRoleDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<UserSummary> {
    return this.usersService.changeRole(id, dto.role as Role, actorOf(request));
  }

  @Patch(':id/active')
  @RequirePermission('manage_users')
  async changeActive(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateActiveSchema)) dto: UpdateActiveDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<UserSummary> {
    return this.usersService.changeActive(id, dto.isActive, actorOf(request));
  }

  /** Restablecer contraseña (solo civil/operador). Rate limit propio en main.ts. */
  @Patch(':id/password')
  @RequirePermission('manage_users')
  async resetPassword(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<UserSummary> {
    return this.usersService.resetPassword(id, dto.password, actorOf(request));
  }
}

function actorOf(request: AuthenticatedRequest): AdminActor {
  return {
    userId: request.user?.id ?? null,
    userEmail: request.user?.email ?? null,
    role: request.user?.role ?? null,
    ip: request.ip ?? request.socket?.remoteAddress ?? null,
  };
}
