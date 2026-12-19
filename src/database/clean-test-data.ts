import { Op } from 'sequelize';
import { sequelize } from '../config/database';
import { env } from '../config/env';
import { Admin } from '../models/Admin';
import { ActivityLog } from '../models/ActivityLog';
import { CommunicationLog } from '../models/CommunicationLog';
import { Course } from '../models/Course';
import { Inquiry } from '../models/Inquiry';
import { Student } from '../models/Student';
import { WhatsAppBotConfig } from '../models/WhatsAppBotConfig';
import { WhatsAppCampaign } from '../models/WhatsAppCampaign';
import { WhatsAppCampaignRecipient } from '../models/WhatsAppCampaignRecipient';
import { WhatsAppMessage } from '../models/WhatsAppMessage';

const SEEDED_STUDENT_EMAILS = [
  'arjun.verma@gmail.com',
  'sneha.patel@outlook.com',
  'vikram.j@gmail.com',
  'tanvi.shinde@gmail.com',
];

const SEEDED_INQUIRY_EMAILS = [
  'aditya.deshmukh@classiclegend.in',
  'pooja.k@autodesign.org',
  'rohan.mehra@plutomobility.com',
];

const TEST_STUDENT_EMAIL_PATTERNS = [
  'candidate_%@test.com',
  'aarav_%@gmail.com',
  '%@example.com',
  '%@tata.test',
  '%@2nomads.design',
];

const TEST_INQUIRY_EMAIL_PATTERNS = [
  'partner_%@designoem.com',
  'nikhil_%@evpulse.io',
  '%@mahindra.test',
  '%@example.com',
  '%@2nomads.design',
];

const TEST_WA_PHONES = ['919999988888', '919823012345', '919876543210', '919359891317', '918421997962'];

function buildStudentTestWhere() {
  return {
    [Op.or]: [
      { email: { [Op.in]: SEEDED_STUDENT_EMAILS } },
      ...TEST_STUDENT_EMAIL_PATTERNS.map((pattern) => ({ email: { [Op.iLike]: pattern } })),
      { fullName: { [Op.in]: ['Test Candidate', 'Integration Tester'] } },
      { phone: { [Op.in]: ['+91 99999 88888', '+919876543210', '+91 9876543210'] } },
    ],
  };
}

function buildInquiryTestWhere() {
  return {
    [Op.or]: [
      { email: { [Op.in]: SEEDED_INQUIRY_EMAILS } },
      ...TEST_INQUIRY_EMAIL_PATTERNS.map((pattern) => ({ email: { [Op.iLike]: pattern } })),
      { name: { [Op.in]: ['Automotive Design Partner', 'Dr. Nikhil Rao (EV Mobility Startup)', 'Mahindra Automotive Team'] } },
      { phone: { [Op.in]: ['+91 98888 77777', '+919876500000'] } },
    ],
  };
}

/**
 * Safely inspect or remove test/seeded CRM, log, and WhatsApp records while preserving admins, courses, and bot config.
 *
 * Flags:
 *   --confirm   Actually execute deletions inside a transaction (default is dry-run preview)
 *   --all-crm   Remove all students, inquiries, comms logs, WhatsApp messages & campaigns
 */
export async function cleanTestData() {
  const confirm = process.argv.includes('--confirm');
  const allCrm = process.argv.includes('--all-crm');

  console.log(`\n🧹 2NOMADS Database Cleanup (${confirm ? 'EXECUTE' : 'DRY RUN'} · ${allCrm ? 'ALL_CRM' : 'TEST_PATTERN'})`);
  console.log(`   Target DB: ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME} (NODE_ENV=${env.NODE_ENV})`);

  await sequelize.authenticate();

  const [adminCount, courseCount, botCount] = await Promise.all([
    Admin.count(),
    Course.count(),
    WhatsAppBotConfig.count(),
  ]);
  console.log(`   Preserved tables: admins=${adminCount}, courses=${courseCount}, whatsapp_bot_configs=${botCount}`);

  const studentWhere = allCrm ? {} : buildStudentTestWhere();
  const inquiryWhere = allCrm ? {} : buildInquiryTestWhere();

  const matchedStudents = await Student.findAll({
    where: studentWhere,
    attributes: ['id', 'fullName', 'email'],
  });
  const matchedInquiries = await Inquiry.findAll({
    where: inquiryWhere,
    attributes: ['id', 'name', 'email'],
  });

  const studentIds = matchedStudents.map((s) => s.id);
  const inquiryIds = matchedInquiries.map((i) => i.id);

  const logWhere = allCrm
    ? {}
    : {
        [Op.or]: [
          ...(studentIds.length > 0
            ? [{ recipientType: 'student', recipientId: { [Op.in]: studentIds } }]
            : []),
          ...(inquiryIds.length > 0
            ? [{ recipientType: 'inquiry', recipientId: { [Op.in]: inquiryIds } }]
            : []),
        ],
      };

  const matchedLogCount =
    allCrm || studentIds.length > 0 || inquiryIds.length > 0
      ? await CommunicationLog.count({ where: logWhere })
      : 0;

  const waMessageWhere = allCrm
    ? {}
    : {
        [Op.or]: [
          { phoneNumber: { [Op.in]: TEST_WA_PHONES } },
          { contactName: { [Op.in]: ['Test Candidate', 'Aarav Deshmukh', 'Integration Tester'] } },
        ],
      };
  const matchedWaMessages = await WhatsAppMessage.count({ where: waMessageWhere });

  const matchedCampaigns = allCrm
    ? await WhatsAppCampaign.count()
    : await WhatsAppCampaign.count({
        where: { name: { [Op.iLike]: '%test%' } },
      });

  const activityWhere = allCrm
    ? {}
    : {
        [Op.or]: [
          ...TEST_STUDENT_EMAIL_PATTERNS.map((pattern) => ({ actorEmail: { [Op.iLike]: pattern } })),
          ...TEST_INQUIRY_EMAIL_PATTERNS.map((pattern) => ({ actorEmail: { [Op.iLike]: pattern } })),
          { actorEmail: { [Op.iLike]: 'test_%' } },
          { actorEmail: { [Op.iLike]: 'e2e_%' } },
        ],
      };
  const matchedActivityLogs = await ActivityLog.count({ where: activityWhere }).catch(() => 0);

  console.log('\n   Matched rows to delete:');
  console.log(`   - students: ${matchedStudents.length}`);
  console.log(`   - inquiries: ${matchedInquiries.length}`);
  console.log(`   - communication_logs: ${matchedLogCount}`);
  console.log(`   - activity_logs: ${matchedActivityLogs}`);
  console.log(`   - whatsapp_messages: ${matchedWaMessages}`);
  console.log(`   - whatsapp_campaigns: ${matchedCampaigns}`);

  if (!confirm) {
    if (matchedStudents.length > 0) {
      console.log('\n   Sample matched students:', matchedStudents.slice(0, 5).map((s) => `${s.fullName} <${s.email}>`));
    }
    if (matchedInquiries.length > 0) {
      console.log('   Sample matched inquiries:', matchedInquiries.slice(0, 5).map((i) => `${i.name} <${i.email}>`));
    }
    console.log('\nℹ️  Dry run only — no rows were deleted. Re-run with --confirm to apply.');
    await sequelize.close();
    return;
  }

  await sequelize.transaction(async (t) => {
    if (allCrm) {
      await WhatsAppCampaignRecipient.destroy({ where: {}, transaction: t });
      await WhatsAppCampaign.destroy({ where: {}, transaction: t });
    } else if (matchedCampaigns > 0) {
      const testCampaigns = await WhatsAppCampaign.findAll({
        where: { name: { [Op.iLike]: '%test%' } },
        attributes: ['id'],
        transaction: t,
      });
      const campaignIds = testCampaigns.map((c) => c.id);
      if (campaignIds.length > 0) {
        await WhatsAppCampaignRecipient.destroy({
          where: { campaignId: { [Op.in]: campaignIds } },
          transaction: t,
        });
        await WhatsAppCampaign.destroy({
          where: { id: { [Op.in]: campaignIds } },
          transaction: t,
        });
      }
    }

    if (matchedWaMessages > 0) {
      await WhatsAppMessage.destroy({ where: waMessageWhere, transaction: t });
    }
    if (matchedLogCount > 0) {
      await CommunicationLog.destroy({ where: logWhere, transaction: t });
    }
    if (matchedActivityLogs > 0) {
      await ActivityLog.destroy({ where: activityWhere, transaction: t });
    }
    if (studentIds.length > 0) {
      await Student.destroy({ where: { id: { [Op.in]: studentIds } }, transaction: t });
    }
    if (inquiryIds.length > 0) {
      await Inquiry.destroy({ where: { id: { [Op.in]: inquiryIds } }, transaction: t });
    }
  });

  console.log('\n✅ Cleanup committed successfully.');
  await sequelize.close();
}

if (require.main === module) {
  cleanTestData().catch(async (err) => {
    console.error('❌ Database cleanup failed:', err);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });
}
