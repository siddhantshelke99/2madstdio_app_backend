import { Request } from 'express';
import { ActivityLog, AuditAction, AuditStatus } from '../models/ActivityLog';
import {
  ActivityLogFilterOptions,
  activityLogRepository,
} from '../repositories/activity-log.repository';

export interface RecordActivityInput {
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  summary: string;
  status?: AuditStatus;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, any>;
}

/**
 * Records and queries system-wide create, update, delete, and login audit trail entries.
 */
export class ActivityLogService {
  private tableReady = false;
  private ensurePromise: Promise<void> | null = null;

  private async ensureTable(): Promise<void> {
    if (this.tableReady) return;
    if (!this.ensurePromise) {
      this.ensurePromise = ActivityLog.sync()
        .then(() => {
          this.tableReady = true;
        })
        .catch((err) => {
          this.ensurePromise = null;
          throw err;
        });
    }
    await this.ensurePromise;
  }

  private extractRequestMeta(req?: Request) {
    if (!req) {
      return { ipAddress: null, userAgent: null };
    }
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      null;
    const rawUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;

    return {
      ipAddress: rawIp ? rawIp.slice(0, 64) : null,
      userAgent: rawUa ? rawUa.slice(0, 512) : null,
    };
  }

  async record(input: RecordActivityInput): Promise<void> {
    try {
      await this.ensureTable();
      await activityLogRepository.create({
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        actorId: input.actorId ?? null,
        actorName: input.actorName ?? null,
        actorEmail: input.actorEmail ?? null,
        summary: input.summary.slice(0, 500),
        status: input.status || 'success',
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        metadata: input.metadata || {},
      });
    } catch (error) {
      console.error('⚠️ [ActivityLog] Failed to persist audit entry:', error);
    }
  }

  async recordFromRequest(
    req: Request,
    input: Omit<RecordActivityInput, 'ipAddress' | 'userAgent'>
  ): Promise<void> {
    const { ipAddress, userAgent } = this.extractRequestMeta(req);
    await this.record({
      ...input,
      actorId: input.actorId ?? req.admin?.id ?? null,
      actorName: input.actorName ?? req.admin?.name ?? null,
      actorEmail: input.actorEmail ?? req.admin?.email ?? null,
      ipAddress,
      userAgent,
      metadata: {
        method: req.method,
        path: req.originalUrl,
        ...(input.metadata || {}),
      },
    });
  }

  async getLogs(filters: ActivityLogFilterOptions = {}) {
    await this.ensureTable();
    return activityLogRepository.findAll(filters);
  }
}

export const activityLogService = new ActivityLogService();
