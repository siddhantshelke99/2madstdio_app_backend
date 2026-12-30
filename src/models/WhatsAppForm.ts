import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface WhatsAppFormField {
  name: string;
  label: string;
  type: 'text' | 'email' | 'phone' | 'select' | 'textarea';
  required?: boolean;
  options?: string[];
}

export interface WhatsAppFormAttributes {
  id: string;
  name: string;
  title: string;
  description: string;
  metaFlowId?: string | null;
  ctaText: string;
  targetType: 'inquiry' | 'registration' | 'custom';
  fields: WhatsAppFormField[];
  isPublished: boolean;
  submissionCount: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppFormCreationAttributes
  extends Optional<
    WhatsAppFormAttributes,
    'id' | 'metaFlowId' | 'ctaText' | 'targetType' | 'fields' | 'isPublished' | 'submissionCount'
  > {}

export class WhatsAppForm
  extends Model<WhatsAppFormAttributes, WhatsAppFormCreationAttributes>
  implements WhatsAppFormAttributes {
  declare id: string;
  declare name: string;
  declare title: string;
  declare description: string;
  declare metaFlowId: string | null;
  declare ctaText: string;
  declare targetType: 'inquiry' | 'registration' | 'custom';
  declare fields: WhatsAppFormField[];
  declare isPublished: boolean;
  declare submissionCount: number;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppForm.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
      unique: true,
    },
    title: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    metaFlowId: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'meta_flow_id',
    },
    ctaText: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'Open Form',
      field: 'cta_text',
    },
    targetType: {
      type: DataTypes.STRING(32),
      allowNull: false,
      defaultValue: 'inquiry',
      field: 'target_type',
    },
    fields: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    isPublished: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_published',
    },
    submissionCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'submission_count',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_forms',
    modelName: 'WhatsAppForm',
    underscored: true,
  }
);
