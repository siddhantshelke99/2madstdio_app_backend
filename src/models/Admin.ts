import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type AdminRole = 'super_admin' | 'staff';

export interface AdminAttributes {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  isActive: boolean;
  otp?: string | null;
  otpExpiresAt?: Date | null;
  otpAttempts?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AdminCreationAttributes
  extends Optional<AdminAttributes, 'id' | 'role' | 'isActive' | 'otp' | 'otpExpiresAt' | 'otpAttempts'> {}

export class Admin extends Model<AdminAttributes, AdminCreationAttributes> implements AdminAttributes {
  declare id: string;
  declare name: string;
  declare email: string;
  declare passwordHash: string;
  declare role: AdminRole;
  declare isActive: boolean;
  declare otp: string | null;
  declare otpExpiresAt: Date | null;
  declare otpAttempts: number;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Admin.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'password_hash',
    },
    role: {
      type: DataTypes.ENUM('super_admin', 'staff'),
      allowNull: false,
      defaultValue: 'staff',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
    otp: {
      type: DataTypes.STRING(128),
      allowNull: true,
      defaultValue: null,
    },
    otpExpiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      field: 'otp_expires_at',
    },
    otpAttempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'otp_attempts',
    },
  },
  {
    sequelize,
    tableName: 'admins',
    modelName: 'Admin',
  }
);
