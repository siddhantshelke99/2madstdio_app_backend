import { sequelize } from '../config/database';
import { Admin } from './Admin';
import { Course } from './Course';
import { Student } from './Student';
import { Inquiry } from './Inquiry';
import { CommunicationLog } from './CommunicationLog';
import { WhatsAppCampaign } from './WhatsAppCampaign';
import { WhatsAppCampaignRecipient } from './WhatsAppCampaignRecipient';
import { WhatsAppMessage } from './WhatsAppMessage';
import { WhatsAppBotConfig } from './WhatsAppBotConfig';
import { ActivityLog } from './ActivityLog';

// Define Associations
Course.hasMany(Student, {
  foreignKey: 'courseId',
  as: 'students',
  onDelete: 'RESTRICT',
});

Student.belongsTo(Course, {
  foreignKey: 'courseId',
  as: 'course',
});

WhatsAppCampaign.hasMany(WhatsAppCampaignRecipient, {
  foreignKey: 'campaignId',
  as: 'recipients',
  onDelete: 'CASCADE',
});

WhatsAppCampaignRecipient.belongsTo(WhatsAppCampaign, {
  foreignKey: 'campaignId',
  as: 'campaign',
});

WhatsAppCampaign.hasMany(WhatsAppMessage, {
  foreignKey: 'campaignId',
  as: 'messages',
  onDelete: 'SET NULL',
});

WhatsAppMessage.belongsTo(WhatsAppCampaign, {
  foreignKey: 'campaignId',
  as: 'campaign',
});

export {
  sequelize,
  Admin,
  Course,
  Student,
  Inquiry,
  CommunicationLog,
  WhatsAppCampaign,
  WhatsAppCampaignRecipient,
  WhatsAppMessage,
  WhatsAppBotConfig,
  ActivityLog,
};
