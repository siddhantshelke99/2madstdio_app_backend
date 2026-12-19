import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type AuditAction = 'create' | 'update' | 'delete' | 'login';
export type AuditStatus = 'success' | 'failed';

export interface ActivityLogAttributes {
  id: string;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  summary: string;
  status: AuditStatus;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ActivityLogCreationAttributes
  extends Optional<
    ActivityLogAttributes,
    'id' | 'entityId' | 'actorId' | 'actorName' | 'actorEmail' | 'status' | 'ipAddress' | 'userAgent' | 'metadata'
  > {}

/**
 * Audit trail record for create, update, delete, and login events across public and admin routes.
 */
export class ActivityLog
  extends Model<ActivityLogAttributes, ActivityLogCreationAttributes>
  implements ActivityLogAttributes {
  declare id: string;
  declare action: AuditAction;
  declare entityType: string;
  declare entityId: string | null;
  declare actorId: string | null;
  declare actorName: string | null;
  declare actorEmail: string | null;
  declare summary: string;
  declare status: AuditStatus;
  declare ipAddress: string | null;
  declare userAgent: string | null;
  declare metadata: Record<string, any>;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

ActivityLog.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    action: {
      type: DataTypes.ENUM('create', 'update', 'delete', 'login'),
      allowNull: false,
    },
    entityType: {
      type: DataTypes.STRING(64),
      allowNull: false,
      field: 'entity_type',
    },
    entityId: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'entity_id',
    },
    actorId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'actor_id',
    },
    actorName: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'actor_name',
    },
    actorEmail: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'actor_email',
    },
    summary: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('success', 'failed'),
      allowNull: false,
      defaultValue: 'success',
    },
    ipAddress: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'ip_address',
    },
    userAgent: {
      type: DataTypes.STRING(512),
      allowNull: true,
      field: 'user_agent',
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
  },
  {
    sequelize,
    tableName: 'activity_logs',
    modelName: 'ActivityLog',
    indexes: [
      { fields: ['action'] },
      { fields: ['entity_type'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
    ],
  }
);
