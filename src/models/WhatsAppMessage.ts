import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type WaMessageDirection = 'inbound' | 'outbound';
export type WaMessageType = 'text' | 'template' | 'image' | 'document' | 'interactive' | 'system';
export type WaMessageStatus = 'received' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';

export interface WhatsAppMessageAttributes {
  id: string;
  waMessageId?: string | null;
  phoneNumber: string;
  contactName?: string | null;
  direction: WaMessageDirection;
  messageType: WaMessageType;
  body: string;
  templateName?: string | null;
  campaignId?: string | null;
  isAiGenerated: boolean;
  status: WaMessageStatus;
  errorMessage?: string | null;
  metadata: Record<string, any>;
  timestamp: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppMessageCreationAttributes
  extends Optional<
    WhatsAppMessageAttributes,
    | 'id'
    | 'waMessageId'
    | 'contactName'
    | 'messageType'
    | 'templateName'
    | 'campaignId'
    | 'isAiGenerated'
    | 'status'
    | 'errorMessage'
    | 'metadata'
    | 'timestamp'
  > {}

/**
 * Stores all inbound and outbound WhatsApp messages for the 2-way Inbox and AI Chatbot memory.
 */
export class WhatsAppMessage
  extends Model<WhatsAppMessageAttributes, WhatsAppMessageCreationAttributes>
  implements WhatsAppMessageAttributes {
  declare id: string;
  declare waMessageId: string | null;
  declare phoneNumber: string;
  declare contactName: string | null;
  declare direction: WaMessageDirection;
  declare messageType: WaMessageType;
  declare body: string;
  declare templateName: string | null;
  declare campaignId: string | null;
  declare isAiGenerated: boolean;
  declare status: WaMessageStatus;
  declare errorMessage: string | null;
  declare metadata: Record<string, any>;
  declare timestamp: Date;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppMessage.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    waMessageId: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'wa_message_id',
    },
    phoneNumber: {
      type: DataTypes.STRING(32),
      allowNull: false,
      field: 'phone_number',
    },
    contactName: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'contact_name',
    },
    direction: {
      type: DataTypes.ENUM('inbound', 'outbound'),
      allowNull: false,
    },
    messageType: {
      type: DataTypes.ENUM('text', 'template', 'image', 'document', 'interactive', 'system'),
      allowNull: false,
      defaultValue: 'text',
      field: 'message_type',
    },
    body: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    templateName: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'template_name',
    },
    campaignId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'campaign_id',
      references: {
        model: 'whatsapp_campaigns',
        key: 'id',
      },
      onDelete: 'SET NULL',
    },
    isAiGenerated: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_ai_generated',
    },
    status: {
      type: DataTypes.ENUM('received', 'queued', 'sent', 'delivered', 'read', 'failed'),
      allowNull: false,
      defaultValue: 'sent',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_messages',
    modelName: 'WhatsAppMessage',
    indexes: [
      { fields: ['wa_message_id'] },
      { fields: ['phone_number', 'timestamp'] },
      { fields: ['campaign_id'] },
    ],
  }
);
