import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface WhatsAppFormSubmissionAttributes {
  id: string;
  formId?: string | null;
  flowToken?: string | null;
  phoneNumber: string;
  contactName?: string | null;
  payload: Record<string, any>;
  submittedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppFormSubmissionCreationAttributes
  extends Optional<
    WhatsAppFormSubmissionAttributes,
    'id' | 'formId' | 'flowToken' | 'contactName' | 'submittedAt'
  > {}

export class WhatsAppFormSubmission
  extends Model<WhatsAppFormSubmissionAttributes, WhatsAppFormSubmissionCreationAttributes>
  implements WhatsAppFormSubmissionAttributes {
  declare id: string;
  declare formId: string | null;
  declare flowToken: string | null;
  declare phoneNumber: string;
  declare contactName: string | null;
  declare payload: Record<string, any>;
  declare submittedAt: Date;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppFormSubmission.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    formId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'form_id',
    },
    flowToken: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'flow_token',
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
    payload: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    submittedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'submitted_at',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_form_submissions',
    modelName: 'WhatsAppFormSubmission',
    underscored: true,
  }
);
