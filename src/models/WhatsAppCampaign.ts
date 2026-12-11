import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type WaAudienceSource = 'students' | 'inquiries' | 'all_crm' | 'custom_numbers';
export type WaCampaignMessageMode = 'template' | 'text';
export type WaCampaignStatus = 'draft' | 'running' | 'completed' | 'partial' | 'failed';

export interface WhatsAppCampaignAttributes {
  id: string;
  name: string;
  description?: string | null;
  audienceSource: WaAudienceSource;
  audienceFilters: Record<string, any>;
  messageMode: WaCampaignMessageMode;
  templateName?: string | null;
  languageCode: string;
  templateParams: string[];
  messageBody?: string | null;
  status: WaCampaignStatus;
  totalRecipients: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  createdBy?: string | null;
  launchedAt?: Date | null;
  completedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppCampaignCreationAttributes
  extends Optional<
    WhatsAppCampaignAttributes,
    | 'id'
    | 'description'
    | 'audienceFilters'
    | 'templateName'
    | 'languageCode'
    | 'templateParams'
    | 'messageBody'
    | 'status'
    | 'totalRecipients'
    | 'sentCount'
    | 'deliveredCount'
    | 'readCount'
    | 'failedCount'
    | 'createdBy'
    | 'launchedAt'
    | 'completedAt'
  > {}

/**
 * Bulk WhatsApp messaging campaign record with delivery counters.
 */
export class WhatsAppCampaign
  extends Model<WhatsAppCampaignAttributes, WhatsAppCampaignCreationAttributes>
  implements WhatsAppCampaignAttributes {
  declare id: string;
  declare name: string;
  declare description: string | null;
  declare audienceSource: WaAudienceSource;
  declare audienceFilters: Record<string, any>;
  declare messageMode: WaCampaignMessageMode;
  declare templateName: string | null;
  declare languageCode: string;
  declare templateParams: string[];
  declare messageBody: string | null;
  declare status: WaCampaignStatus;
  declare totalRecipients: number;
  declare sentCount: number;
  declare deliveredCount: number;
  declare readCount: number;
  declare failedCount: number;
  declare createdBy: string | null;
  declare launchedAt: Date | null;
  declare completedAt: Date | null;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppCampaign.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    audienceSource: {
      type: DataTypes.ENUM('students', 'inquiries', 'all_crm', 'custom_numbers'),
      allowNull: false,
      field: 'audience_source',
    },
    audienceFilters: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
      field: 'audience_filters',
    },
    messageMode: {
      type: DataTypes.ENUM('template', 'text'),
      allowNull: false,
      defaultValue: 'template',
      field: 'message_mode',
    },
    templateName: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'template_name',
    },
    languageCode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'en',
      field: 'language_code',
    },
    templateParams: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
      field: 'template_params',
    },
    messageBody: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'message_body',
    },
    status: {
      type: DataTypes.ENUM('draft', 'running', 'completed', 'partial', 'failed'),
      allowNull: false,
      defaultValue: 'draft',
    },
    totalRecipients: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'total_recipients',
    },
    sentCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'sent_count',
    },
    deliveredCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'delivered_count',
    },
    readCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'read_count',
    },
    failedCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'failed_count',
    },
    createdBy: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'created_by',
    },
    launchedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'launched_at',
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'completed_at',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_campaigns',
    modelName: 'WhatsAppCampaign',
  }
);
