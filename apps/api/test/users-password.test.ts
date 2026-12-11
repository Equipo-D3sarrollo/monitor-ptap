/**
 * `PATCH /api/users/:id/password`: el admin restablece la contraseña de quien la olvidó.
 * Solo sobre civil u operador; jefe y admin quedan fuera. Hash real (Argon2id + pepper) y login
 * real después, para comprobar que la nueva entra y la vieja ya no.
 */
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Role } from '@ptap/shared';
import { AuditLogService, type AuditEntry } from '../src/infrastructure/audit/audit-log.service';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { EmailVerificationRepository } from '../src/modules/auth/email-verification.repository';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../src/modules/auth/guards/permission.guard';
import { JwtService } from '../src/modules/auth/jwt.service';
import { PasswordHashingService } from '../src/modules/auth/password-hashing.service';
import { EmailService } from '../src/modules/email/email.service';
import { UsersController } from '../src/modules/users/users.controller';
import { UsersRepository, type UserRecord } from '../src/modules/users/users.repository';
import { UsersService } from '../src/modules/users/users.service';

process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-users-password';
process.env.PASSWORD_PEPPER_CURRENT_VERSION = process.env.PASSWORD_PEPPER_CURRENT_VERSION ?? '1';
process.env.PASSWORD_PEPPER_V1_BASE64 =
  process.env.PASSWORD_PEPPER_V1_BASE64 ?? Buffer.alloc(64, 9).toString('base64');

const OLD = 'Vieja123!';
const NEW = 'Nueva#2026x';
const USERS: [string, Role][] = [
  ['admin-1', 'admin'], ['admin-2', 'admin'], ['jefe-1', 'jefe'], ['civil-1', 'civil'], ['operador-1', 'operador'],
];

async function fakeRepo() {
  const hashing = new PasswordHashingService();
  const { passwordHash, pepperVersion } = await hashing.hashPassword(OLD);
  const records = new Map<string, UserRecord>(USERS.map(([id, role]) => [id, {
    id, email: `${id}@ptap.co`, name: id.toUpperCase(), role, plant: 'montebello',
    passwordHash, pepperVersion, isActive: true, emailVerified: true,
  } as UserRecord]));
  const writes: string[] = [];
  return {
    records,
    writes,
    findById: async (id: string) => records.get(id) ?? null,
    findByEmail: async (email: string) => [...records.values()].find((r) => r.email === email) ?? null,
    findSummaryById: async (id: string) => {
      const r = records.get(id);
      return r ? { id, email: r.email, name: r.name, phone: null, role: r.role, plant: r.plant,
        isActive: r.isActive, emailVerified: true, lastLoginAt: null, createdAt: null } : null;
    },
    updatePassword: async (id: string, hash: string, version: number) => {
      writes.push(id);
      const r = records.get(id)!;
      // Igual que el repositorio real: la hora del cambio sale de Node.
      records.set(id, { ...r, passwordHash: hash, pepperVersion: version, passwordChangedAt: new Date() });
    },
    touchLastLogin: async () => undefined,
  } as unknown as UsersRepository & { records: Map<string, UserRecord>; writes: string[] };
}

async function buildApp() {
  const repo = await fakeRepo();
  const calls: AuditEntry[] = [];
  @Module({
    controllers: [UsersController, AuthController],
    providers: [
      UsersService, AuthService, JwtAuthGuard, PermissionGuard, JwtService, PasswordHashingService,
      { provide: UsersRepository, useValue: repo },
      { provide: AuditLogService, useValue: { record: async (e: AuditEntry) => { calls.push(e); } } },
      { provide: EmailVerificationRepository, useValue: {} },
      { provide: EmailService, useValue: {} },
    ],
  })
  class UsersPasswordTestModule {}

  const moduleRef = await Test.createTestingModule({ imports: [UsersPasswordTestModule] }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  const jwt = moduleRef.get(JwtService) as JwtService;
  const bearer = (id: string) => {
    const r = repo.records.get(id)!;
    return `Bearer ${jwt.sign({ sub: id, email: r.email, name: r.name, role: r.role as Role, plant: r.plant })}`;
  };
  const reset = (caller: string, target: string, body: object = { password: NEW }) =>
    request(app.getHttpServer()).patch(`/api/users/${target}/password`).set('Authorization', bearer(caller)).send(body);
  const login = (id: string, password: string) =>
    request(app.getHttpServer()).post('/api/auth/login').send({ email: `${id}@ptap.co`, password });
  return { app, repo, calls, reset, login, jwt };
}

for (const target of ['civil-1', 'operador-1']) {
  test(`users-password: admin restablece a ${target}; entra con la nueva y no con la vieja`, async () => {
    const { app, calls, reset, login } = await buildApp();
    try {
      const res = await reset('admin-1', target).expect(200);
      assert.equal(res.body.id, target);
      assert.equal('passwordHash' in res.body, false);

      await login(target, NEW).expect(201);
      await login(target, OLD).expect(401);

      const audit = calls.find((c) => c.eventType === 'user.password_reset');
      assert.ok(audit);
      assert.equal(audit.userId, 'admin-1');
      assert.deepEqual(audit.detail, { targetUserId: target, targetEmail: `${target}@ptap.co`, targetRole: target.split('-')[0] });
      const all = JSON.stringify(calls);
      assert.ok(!all.includes(NEW) && !all.includes('$argon2'), 'la auditoría no lleva la contraseña ni el hash');
    } finally {
      await app.close();
    }
  });
}

test('users-password: jefe u otro admin → 403, sin escribir', async () => {
  const { app, repo, reset, login } = await buildApp();
  try {
    await reset('admin-1', 'jefe-1').expect(403);
    await reset('admin-1', 'admin-2').expect(403);
    assert.deepEqual(repo.writes, []);
    await login('jefe-1', OLD).expect(201);
  } finally {
    await app.close();
  }
});

test('users-password: quien llama no es admin → 403 (jefe, operador, civil)', async () => {
  const { app, repo, reset } = await buildApp();
  try {
    await reset('jefe-1', 'civil-1').expect(403);
    await reset('operador-1', 'civil-1').expect(403);
    await reset('civil-1', 'operador-1').expect(403);
    assert.deepEqual(repo.writes, []);
  } finally {
    await app.close();
  }
});

test('users-password: contraseña débil o campos extra → 400; propia → 400; inexistente → 404', async () => {
  const { app, repo, reset } = await buildApp();
  try {
    for (const password of ['corta1!', 'sinmayuscula1!', 'SINMINUSCULA1!', 'SinDigito!!', 'SinSimbolo12']) {
      const res = await reset('admin-1', 'civil-1', { password }).expect(400);
      assert.ok(res.body.fieldErrors.password?.length, password);
    }
    await reset('admin-1', 'civil-1', { password: NEW, role: 'admin' }).expect(400);
    await reset('admin-1', 'admin-1').expect(400);
    await reset('admin-1', 'no-existe').expect(404);
    assert.deepEqual(repo.writes, []);
  } finally {
    await app.close();
  }
});

test('users-password: sin token → 401', async () => {
  const { app } = await buildApp();
  try {
    await request(app.getHttpServer()).patch('/api/users/civil-1/password').send({ password: NEW }).expect(401);
  } finally {
    await app.close();
  }
});

test('users-password: el restablecimiento cierra las sesiones abiertas; el login nuevo sí entra', async () => {
  const { app, reset, login, jwt } = await buildApp();
  try {
    // Sesión abierta un minuto antes del restablecimiento (iat explícito: sin dormir un segundo).
    const antes = Math.floor(Date.now() / 1000) - 60;
    const viejo = jwt.sign({ sub: 'civil-1', email: 'civil-1@ptap.co', name: 'CIVIL-1', role: 'civil', plant: 'montebello', iat: antes });
    const me = (token: string) => request(app.getHttpServer()).get('/api/users/me').set('Authorization', `Bearer ${token}`);
    await me(viejo).expect(200);

    await reset('admin-1', 'civil-1').expect(200);

    const rechazo = await me(viejo).expect(401);
    assert.equal(rechazo.body.code, 'password_changed');
    assert.equal(rechazo.body.message, 'Tu contraseña cambió. Vuelve a iniciar sesión.');

    const nuevo = await login('civil-1', NEW).expect(201);
    await me(nuevo.body.token).expect(200);
  } finally {
    await app.close();
  }
});
