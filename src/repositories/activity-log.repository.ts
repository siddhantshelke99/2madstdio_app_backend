import { Op } from 'sequelize';
import {
  ActivityLog,
  ActivityLogCreationAttributes,
  AuditAction,
  AuditStatus,
} from '../models/ActivityLog';
import { PaginatedResult } from './base.repository';

export interface ActivityLogFilterOptions {
  action?: AuditAction;
  entityType?: string;
  status?: AuditStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export class ActivityLogRepository {
  async create(data: ActivityLogCreationAttributes): Promise<ActivityLog> {
    return ActivityLog.create(data);
  }

  async findAll(options: ActivityLogFilterOptions = {}): Promise<PaginatedResult<ActivityLog>> {
    const { action, entityType, status, search, page = 1, limit = 30 } = options;
    const offset = (page - 1) * limit;

    const where: any = {};
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (status) where.status = status;
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      where[Op.or] = [
        { summary: { [Op.iLike]: q } },
        { actorName: { [Op.iLike]: q } },
        { actorEmail: { [Op.iLike]: q } },
        { entityType: { [Op.iLike]: q } },
        { entityId: { [Op.iLike]: q } },
      ];
    }

    const { rows, count } = await ActivityLog.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });

    return {
      data: rows,
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
    };
  }
}

export const activityLogRepository = new ActivityLogRepository();
