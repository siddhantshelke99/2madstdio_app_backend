import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface WhatsAppAutomationRuleAttributes {
  id: string;
  eventKey: string;
  title: string;
  description: string;
  isEnabled: boolean;
  templateName?: string | null;
  messageBody: string;
  lastTriggeredAt?: Date | null;
  triggerCount: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppAutomationRuleCreationAttributes
  extends Optional<
    WhatsAppAutomationRuleAttributes,
    'id' | 'isEnabled' | 'templateName' | 'lastTriggeredAt' | 'triggerCount'
  > {}

/**
 * Event-driven WhatsApp automation rules (toggled from Admin -> WhatsApp -> Automations).
 */
export class WhatsAppAutomationRule
  extends Model<WhatsAppAutomationRuleAttributes, WhatsAppAutomationRuleCreationAttributes>
  implements WhatsAppAutomationRuleAttributes {
  declare id: string;
  declare eventKey: string;
  declare title: string;
  declare description: string;
  declare isEnabled: boolean;
  declare templateName: string | null;
  declare messageBody: string;
  declare lastTriggeredAt: Date | null;
  declare triggerCount: number;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppAutomationRule.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    eventKey: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      field: 'event_key',
    },
    title: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_enabled',
    },
    templateName: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'template_name',
    },
    messageBody: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'message_body',
    },
    lastTriggeredAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'last_triggered_at',
    },
    triggerCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'trigger_count',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_automation_rules',
    modelName: 'WhatsAppAutomationRule',
    underscored: true,
  }
);
