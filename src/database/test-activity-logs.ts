import assert from 'node:assert/strict';
import { Request } from 'express';
import { ActivityLogService } from '../services/activity-log.service';
import { activityLogRepository } from '../repositories/activity-log.repository';
import { activityLogsQuerySchema } from '../validations/communication.validation';

const run = async () => {
  // 1. Validate query schema supports create/update/delete/login filters & rejects unknown actions
  const parsed = activityLogsQuerySchema.parse({
    action: 'login',
    entityType: 'auth',
    status: 'failed',
    search: 'admin@2nomads.com',
    page: '2',
    limit: '25',
  });
  assert.equal(parsed.action, 'login');
  assert.equal(parsed.entityType, 'auth');
  assert.equal(parsed.status, 'failed');
  assert.equal(parsed.page, 2);
  assert.equal(parsed.limit, 25);

  assert.throws(() => activityLogsQuerySchema.parse({ action: 'unknown' }));

  // 2. Unit-test ActivityLogService recording for create, update, login, delete
  const service = new ActivityLogService();
  (service as any).tableReady = true;

  const captured: any[] = [];
  const origCreate = activityLogRepository.create.bind(activityLogRepository);
  const origFindAll = activityLogRepository.findAll.bind(activityLogRepository);

  (activityLogRepository as any).create = async (data: any) => {
    captured.push(data);
    return data as any;
  };
  (activityLogRepository as any).findAll = async (filters: any) => ({
    data: captured.filter((item) => !filters.action || item.action === filters.action),
    total: captured.length,
    page: filters.page || 1,
    limit: filters.limit || 50,
    totalPages: 1,
  });

  try {
    const mockReq = {
      method: 'POST',
      originalUrl: '/api/v1/admin/courses',
      ip: '127.0.0.1',
      headers: {
        'x-forwarded-for': '203.0.113.5, 10.0.0.1',
        'user-agent': 'VitestAuditProbe/1.0',
      },
      admin: {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Lead Admin',
        email: 'admin@2nomadstudio.com',
        role: 'super_admin',
      },
    } as unknown as Request;

    await service.recordFromRequest(mockReq, {
      action: 'create',
      entityType: 'course',
      entityId: 'course-1',
      summary: 'Created course: Concept Sketching',
      metadata: { title: 'Concept Sketching' },
    });
    await service.recordFromRequest(mockReq, {
      action: 'update',
      entityType: 'course',
      entityId: 'course-1',
      summary: 'Updated course: Concept Sketching',
    });
    await service.recordFromRequest(mockReq, {
      action: 'login',
      entityType: 'auth',
      entityId: '11111111-1111-4111-8111-111111111111',
      status: 'success',
      summary: 'Admin signed in: admin@2nomadstudio.com',
    });
    await service.recordFromRequest(mockReq, {
      action: 'delete',
      entityType: 'course',
      entityId: 'course-1',
      summary: 'X'.repeat(600),
    });

    assert.equal(captured.length, 4);
    assert.deepEqual(
      captured.map((c) => c.action),
      ['create', 'update', 'login', 'delete']
    );
    assert.equal(captured[0].ipAddress, '203.0.113.5');
    assert.equal(captured[0].userAgent, 'VitestAuditProbe/1.0');
    assert.equal(captured[0].actorEmail, 'admin@2nomadstudio.com');
    assert.equal(captured[0].metadata.method, 'POST');
    assert.equal(captured[0].metadata.path, '/api/v1/admin/courses');
    assert.equal(captured[3].summary.length, 500);

    const queried = await service.getLogs({ action: 'delete' });
    assert.equal(queried.data.length, 1);
    assert.equal(queried.data[0].action, 'delete');

    // Verify failure in persistence never throws out to request handlers
    (activityLogRepository as any).create = async () => {
      throw new Error('simulated DB error');
    };
    const origError = console.error;
    console.error = () => {};
    try {
      await service.recordFromRequest(mockReq, {
        action: 'update',
        entityType: 'student',
        summary: 'Non-fatal failure test',
      });
    } finally {
      console.error = origError;
    }
  } finally {
    (activityLogRepository as any).create = origCreate;
    (activityLogRepository as any).findAll = origFindAll;
  }

  console.log('✅ All backend ActivityLogService unit tests passed.');
};

run().catch((err) => {
  console.error('❌ ActivityLogService test failed:', err);
  process.exit(1);
});
