import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface WhatsAppContactAttributes {
  id: string;
  phoneNumber: string;
  name?: string | null;
  tags: string[];
  notes?: string | null;
  optedOut: boolean;
  optedOutAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppContactCreationAttributes
  extends Optional<
    WhatsAppContactAttributes,
    'id' | 'name' | 'tags' | 'notes' | 'optedOut' | 'optedOutAt'
  > {}

/**
 * Stores WhatsApp-specific contact metadata (tags, notes, broadcast opt-out)
 * merged with CRM Students, Inquiries, and Inbox threads.
 */
export class WhatsAppContact
  extends Model<WhatsAppContactAttributes, WhatsAppContactCreationAttributes>
  implements WhatsAppContactAttributes {
  declare id: string;
  declare phoneNumber: string;
  declare name: string | null;
  declare tags: string[];
  declare notes: string | null;
  declare optedOut: boolean;
  declare optedOutAt: Date | null;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppContact.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    phoneNumber: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
      field: 'phone_number',
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    tags: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    optedOut: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'opted_out',
    },
    optedOutAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'opted_out_at',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_contacts',
    modelName: 'WhatsAppContact',
    underscored: true,
  }
);
