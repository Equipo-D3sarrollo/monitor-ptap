/**
 * `GET/PATCH /api/users/me`: cualquier usuario autenticado lee y edita SUS datos de contacto
 * (nombre y celular). Correo, rol y planta no se pueden cambiar por aquí, y el id sale siempre del
 * JWT, nunca del body.
 */
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Role, UserSummary } from '@ptap/shared';
import { AuditLogService, type AuditEntry } from '../src/infrastructure/audit/audit-log.service';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../src/modules/auth/guards/permission.guard';
import { JwtService } from '../src/modules/auth/jwt.service';
import { PasswordHashingService } from '../src/modules/auth/password-hashing.service';
import { UsersController } from '../src/modules/users/users.controller';
import { UsersRepository } from '../src/modules/users/users.repository';
import { UsersService } from '../src/modules/users/users.service';

process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-users-me';

function summary(id: string, role: Role, name: string): UserSummary {
  return {
    id, email: `${id}@ptap.co`, name, phone: '3001112233', role,
    plant: 'montebello', isActive: true, emailVerified: true, lastLoginAt: null, createdAt: null,
  };
}

function fakeRepo() {
  const store = new Map<string, UserSummary>([
    ['civil-1', summary('civil-1', 'civil', 'ANA CIVIL')],
    ['operador-1', summary('operador-1', 'operador', 'LUIS OPERADOR')],
    ['otro-1', summary('otro-1', 'operador', 'OTRO OPERADOR')],
  ]);
  const updates: { id: string; name: string; phone: string }[] = [];
  return {
    store,
    updates,
    findById: async (id: string) => {
      const u = store.get(id);
      return u ? { id, email: u.email, name: u.name, role: u.role, plant: u.plant, passwordHash: 'x', pepperVersion: 1, isActive: true } : null;
    },
    findSummaryById: async (id: string) => store.get(id) ?? null,
    updateProfile: async (id: string, p: { name: string; phone: string }) => {
      updates.push({ id, ...p });
      const u = store.get(id);
      if (u) store.set(id, { ...u, ...p });
    },
  } as unknown as UsersRepository & { store: Map<string, UserSummary>; updates: { id: string; name: string; phone: string }[] };
}

async function buildApp() {
  const repo = fakeRepo();
  const calls: AuditEntry[] = [];
  const audit = { record: async (e: AuditEntry) => { calls.push(e); } } as unknown as AuditLogService;
  @Module({
    controllers: [UsersController],
    providers: [
      UsersService, JwtAuthGuard, PermissionGuard, JwtService, PasswordHashingService,
      { provide: UsersRepository, useValue: repo },
      { provide: AuditLogService, useValue: audit },
    ],
  })
  class UsersMeTestModule {}

  const moduleRef = await Test.createTestingModule({ imports: [UsersMeTestModule] }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  const jwt = moduleRef.get(JwtService) as JwtService;
  const bearer = (id: string) => {
    const u = repo.store.get(id)!;
    return `Bearer ${jwt.sign({ sub: id, email: u.email, name: u.name, role: u.role, plant: u.plant })}`;
  };
  return { app, repo, calls, bearer };
}

test('users-me: GET devuelve los datos de quien llama (también al civil), sin secretos', async () => {
  const { app, bearer } = await buildApp();
  try {
    const res = await request(app.getHttpServer()).get('/api/users/me').set('Authorization', bearer('civil-1')).expect(200);
    assert.equal(res.body.id, 'civil-1');
    assert.equal(res.body.phone, '3001112233');
    assert.equal('passwordHash' in res.body, false);
  } finally {
    await app.close();
  }
});

test('users-me: PATCH actualiza nombre (en MAYÚSCULAS) y celular, y lo audita con from→to', async () => {
  const { app, repo, calls, bearer } = await buildApp();
  try {
    const res = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set('Authorization', bearer('operador-1'))
      .send({ name: '  josé pérez ', phone: '3209998877' })
      .expect(200);
    assert.equal(res.body.name, 'JOSÉ PÉREZ');
    assert.equal(res.body.phone, '3209998877');
    assert.equal(res.body.role, 'operador', 'el rol no cambia');
    assert.deepEqual(repo.updates, [{ id: 'operador-1', name: 'JOSÉ PÉREZ', phone: '3209998877' }]);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].eventType, 'user.profile_updated');
    assert.equal(calls[0].userId, 'operador-1');
    assert.deepEqual(calls[0].detail, {
      targetUserId: 'operador-1',
      from: { name: 'LUIS OPERADOR', phone: '3001112233' },
      to: { name: 'JOSÉ PÉREZ', phone: '3209998877' },
    });
  } finally {
    await app.close();
  }
});

test('users-me: sin cambios no escribe ni audita; la auditoría solo lleva lo que cambió', async () => {
  const { app, repo, calls, bearer } = await buildApp();
  try {
    await request(app.getHttpServer())
      .patch('/api/users/me').set('Authorization', bearer('civil-1'))
      .send({ name: 'ana civil', phone: '3001112233' }).expect(200);
    assert.equal(repo.updates.length, 0);
    assert.equal(calls.length, 0);

    await request(app.getHttpServer())
      .patch('/api/users/me').set('Authorization', bearer('civil-1'))
      .send({ name: 'ana civil', phone: '3110000000' }).expect(200);
    assert.deepEqual(calls[0].detail, { targetUserId: 'civil-1', from: { phone: '3001112233' }, to: { phone: '3110000000' } });
  } finally {
    await app.close();
  }
});

test('users-me: celular o nombre inválidos → 400 con el motivo por campo, sin escribir', async () => {
  const { app, repo, bearer } = await buildApp();
  try {
    for (const phone of ['300111223', '30011122334', '300-111-2233', '']) {
      const res = await request(app.getHttpServer())
        .patch('/api/users/me').set('Authorization', bearer('civil-1'))
        .send({ name: 'Ana', phone }).expect(400);
      assert.deepEqual(res.body.fieldErrors.phone, ['El celular debe tener exactamente 10 dígitos'], phone);
    }
    for (const name of ['A', 'Ana <b>', 'www.spam.com', 'Ana 2']) {
      await request(app.getHttpServer())
        .patch('/api/users/me').set('Authorization', bearer('civil-1'))
        .send({ name, phone: '3001112233' }).expect(400);
    }
    assert.equal(repo.updates.length, 0);
  } finally {
    await app.close();
  }
});

test('users-me: correo, rol, planta o id en el body → 400 (no se ignoran) y nunca se edita a otro', async () => {
  const { app, repo, bearer } = await buildApp();
  try {
    for (const extra of [{ email: 'x@ptap.co' }, { role: 'admin' }, { plant: 'sirena' }, { id: 'otro-1' }]) {
      await request(app.getHttpServer())
        .patch('/api/users/me').set('Authorization', bearer('civil-1'))
        .send({ name: 'Ana', phone: '3001112233', ...extra }).expect(400);
    }
    assert.equal(repo.updates.length, 0);
    assert.equal(repo.store.get('otro-1')!.name, 'OTRO OPERADOR');
  } finally {
    await app.close();
  }
});

test('users-me: sin token → 401 (GET y PATCH)', async () => {
  const { app, repo } = await buildApp();
  try {
    await request(app.getHttpServer()).get('/api/users/me').expect(401);
    await request(app.getHttpServer()).patch('/api/users/me').send({ name: 'Ana', phone: '3001112233' }).expect(401);
    await request(app.getHttpServer())
      .patch('/api/users/me').set('Authorization', 'Bearer no-es-un-jwt')
      .send({ name: 'Ana', phone: '3001112233' }).expect(401);
    assert.equal(repo.updates.length, 0);
  } finally {
    await app.close();
  }
});
