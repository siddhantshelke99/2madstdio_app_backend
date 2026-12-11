import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type WaRecipientSourceType = 'student' | 'inquiry' | 'custom';
export type WaCampaignRecipientStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface WhatsAppCampaignRecipientAttributes {
  id: string;
  campaignId: string;
  recipientName?: string | null;
  phoneNumber: string;
  sourceType: WaRecipientSourceType;
  sourceId?: string | null;
  resolvedParams: string[];
  waMessageId?: string | null;
  status: WaCampaignRecipientStatus;
  errorMessage?: string | null;
  sentAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppCampaignRecipientCreationAttributes
  extends Optional<
    WhatsAppCampaignRecipientAttributes,
    'id' | 'recipientName' | 'sourceType' | 'sourceId' | 'resolvedParams' | 'waMessageId' | 'status' | 'errorMessage' | 'sentAt'
  > {}

/**
 * Per-recipient delivery status tracking for a bulk WhatsApp campaign.
 */
export class WhatsAppCampaignRecipient
  extends Model<WhatsAppCampaignRecipientAttributes, WhatsAppCampaignRecipientCreationAttributes>
  implements WhatsAppCampaignRecipientAttributes {
  declare id: string;
  declare campaignId: string;
  declare recipientName: string | null;
  declare phoneNumber: string;
  declare sourceType: WaRecipientSourceType;
  declare sourceId: string | null;
  declare resolvedParams: string[];
  declare waMessageId: string | null;
  declare status: WaCampaignRecipientStatus;
  declare errorMessage: string | null;
  declare sentAt: Date | null;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppCampaignRecipient.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    campaignId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'campaign_id',
      references: {
        model: 'whatsapp_campaigns',
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    recipientName: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'recipient_name',
    },
    phoneNumber: {
      type: DataTypes.STRING(32),
      allowNull: false,
      field: 'phone_number',
    },
    sourceType: {
      type: DataTypes.ENUM('student', 'inquiry', 'custom'),
      allowNull: false,
      defaultValue: 'custom',
      field: 'source_type',
    },
    sourceId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'source_id',
    },
    resolvedParams: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
      field: 'resolved_params',
    },
    waMessageId: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'wa_message_id',
    },
    status: {
      type: DataTypes.ENUM('pending', 'sent', 'delivered', 'read', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
    },
    sentAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'sent_at',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_campaign_recipients',
    modelName: 'WhatsAppCampaignRecipient',
    indexes: [
      { fields: ['campaign_id'] },
      { fields: ['wa_message_id'] },
    ],
  }
);
