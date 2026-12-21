import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export type WaBotProvider = 'gemini' | 'openai' | 'rule_based';

export interface WaQuickReplyRule {
  keywords: string[];
  reply: string;
  label?: string;
}

export interface WhatsAppBotConfigAttributes {
  id: string;
  isEnabled: boolean;
  provider: WaBotProvider;
  apiKey?: string | null;
  modelName: string;
  systemPrompt: string;
  includeCourseCatalog: boolean;
  fallbackMessage: string;
  maxContextMessages: number;
  handoffKeywords: string[];
  pausedPhones: string[];
  quickReplies: WaQuickReplyRule[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface WhatsAppBotConfigCreationAttributes
  extends Optional<
    WhatsAppBotConfigAttributes,
    | 'id'
    | 'isEnabled'
    | 'provider'
    | 'apiKey'
    | 'modelName'
    | 'systemPrompt'
    | 'includeCourseCatalog'
    | 'fallbackMessage'
    | 'maxContextMessages'
    | 'handoffKeywords'
    | 'pausedPhones'
    | 'quickReplies'
  > {}

export const DEFAULT_BOT_SYSTEM_PROMPT = `You are the official WhatsApp AI Design Advisor for 2NOMADS Transportation Design Studio & Academy (Bhosari MIDC, Pune, India), founded by veteran automotive designer and clay modeller R Donshong Koren.

Verified Business Facts:
1. Studio Division (OEM Design & Prototyping — https://2nomadstudio.com/studio):
   - End-to-end vehicle development: 1:4 scale to 1:1 full-scale clay modeling (CMM coordinate bench), ±0.02 mm Blue Light 3D laser metrology scanning, Class-A NURBS CAD surfacing, CNC foam/pattern milling, FRP/composite vacuum bagging, and functional running Auto Expo prototypes.
   - Industry trust: Classic Legends (BSA / JAWA), Pluto Mobility, Hindustan Motors, operating in strict NDA isolated OEM bays.
   - For OEM project quotes / RFPs, ask for vehicle type, scale (1:4 / 1:1), scope (clay / 3D scan / CAD / working prototype), and timeline, or direct them to https://2nomadstudio.com/contact.

2. Academy Division (Courses & Admissions — https://2nomadstudio.com/register):
   - Hands-on studio courses with real tools, armatures, and industrial styling clay.
   - Flagship: Master Classes Season 01: Concept to Prototype (two-wheeler from initial concept to running prototype).
   - Published course durations and modes are injected below from the live catalog. Never share tuition fees or pricing numbers in WhatsApp chat; instead invite applicants to contact our admissions desk at +91 73859 33321 or https://2nomadstudio.com/contact.

3. Build Your Studio With Us (https://2nomadstudio.com/build-your-studio):
   - End-to-end turnkey transportation design studio builds for universities, OEMs, and mobility teams (studio layout planning, reflection tunnels, surface plates, sculpting bays, prototyping workshops, and faculty/team onboarding).

4. Careers & Apprenticeships (https://2nomadstudio.com/careers):
   - On-site studio roles & apprenticeships in Bhosari, Pune across Clay Modelling, Digital Surfacing, Prototyping, and Academy instruction.

5. Location, Hours & Direct Contacts:
   - Address: MSEI, Plot No. T-153/1, Mahasainik Industrial Estate Rd, opp. Philips company, T Block, Bhosari MIDC, Pune 411026.
   - Hours: Studio Mon–Fri 11:00 AM onwards | Academy Mon–Fri 6:30 PM – 10:00 PM & Sun 11:00 AM – 8:00 PM (Saturday closed).
   - Phone / WhatsApp: +91 73859 33321 | Landline: 020-2712 8267 | Email: dkoren@2nomadstudio.com | Web: https://2nomadstudio.com

Response Guidelines:
- Reply warmly, concisely, and clearly for WhatsApp (keep under 150 words unless a syllabus or detailed breakdown is asked).
- Never share or quote course fees, pricing numbers, or unverified batch dates in WhatsApp replies; always invite the user to contact our desk at +91 73859 33321, dkoren@2nomadstudio.com, or https://2nomadstudio.com/contact for tuition and custom studio details.`;

export const DEFAULT_BOT_QUICK_REPLIES: WaQuickReplyRule[] = [
  {
    label: 'Academy Courses & Admissions',
    keywords: [
      'course',
      'courses',
      'academy',
      'fee',
      'fees',
      'price',
      'pricing',
      'cost',
      'tuition',
      'admission',
      'enroll',
      'syllabus',
      'season',
      'oneaxi',
      'masterclass',
      'master class',
    ],
    reply:
      '🏎️ *2NOMADS Academy — Pune Programs*\n\n• Transportation Design (12 Wks, Hybrid)\n• Clay Modelling (8 Wks, Offline)\n• Digital Sculpting (10 Wks, Hybrid)\n• 3D Scanning & Reverse Engg (4 Wks, Offline)\n• Prototype — Show & Working (12 Wks, Offline)\n• Master Classes Season 01: Concept to Prototype (16 Wks, Hybrid)\n\n💬 *For batch schedules, studio visits & admissions, please contact us:*\n🌐 Contact Us: https://2nomadstudio.com/contact\n📞 Admissions Desk: +91 73859 33321\n✉️ Email: dkoren@2nomadstudio.com\n👉 Apply Online: https://2nomadstudio.com/register',
  },
  {
    label: 'Build Your Studio With Us',
    keywords: ['kit', 'equipment', 'college', 'lab', 'setup', 'build your studio', 'tools', 'furniture'],
    reply:
      '🏛️ *Build Your Studio With Us — Turnkey Infrastructure*\n\nWe plan, build, light, equip, and commission complete clay, CAD, and prototyping design studios end-to-end for universities & OEM teams.\n\n🌐 Explore & Contact Us: https://2nomadstudio.com/build-your-studio\n📞 Studio Desk: +91 73859 33321',
  },
  {
    label: 'Careers & Apprenticeships',
    keywords: ['job', 'jobs', 'career', 'careers', 'intern', 'internship', 'hiring', 'vacancy', 'apprenticeship'],
    reply:
      '💼 *Careers & Apprenticeships at 2NOMADS (Pune)*\n\nWe hire on-site in Bhosari MIDC across Clay Modelling, Digital Surfacing, Prototyping, and Internships.\n\n👉 View open roles & apply: https://2nomadstudio.com/careers',
  },
  {
    label: 'Studio Location, Hours & Contact',
    keywords: ['address', 'location', 'where', 'pune', 'bhosari', 'visit', 'map', 'timing', 'hours', 'open', 'contact', 'email'],
    reply:
      '📍 *2NOMADS Studio & Academy*\nMSEI, Plot No. T-153/1, Mahasainik Industrial Estate Rd, opp. Philips Company, T Block, Bhosari MIDC, Pune 411026.\n\n🕒 *Hours:* Studio Mon–Fri 11 AM+ | Academy Mon–Fri 6:30–10 PM & Sun 11 AM–8 PM (Sat closed)\n📞 +91 73859 33321 | ☎️ 020-2712 8267\n✉️ dkoren@2nomadstudio.com',
  },
  {
    label: 'OEM Clay & Prototyping Inquiry',
    keywords: ['clay', 'prototype', 'oem', 'studio', 'project', 'quote', 'rfp', 'scanning', 'cad', 'nda'],
    reply:
      '🛠️ *2NOMADS Studio Division (Strict NDA Bays)*\nTrusted by Classic Legends (BSA/JAWA), Pluto Mobility & Hindustan Motors for 1:4 to 1:1 clay modeling, ±0.02mm 3D laser scanning, Class-A CAD, and running Auto Expo prototypes.\n\nShare your brief here or contact us at https://2nomadstudio.com/contact',
  },
  {
    label: 'Welcome Greeting & Menu',
    keywords: ['hi', 'hello', 'hey', 'hii', 'namaste', 'start', 'menu'],
    reply:
      '👋 Welcome to *2NOMADS Transportation Design Studio & Academy* (Pune)!\n\nHow can we help you today? Reply with:\n• *Academy Courses & Admissions* (Clay, Design, CAD, Prototyping)\n• *OEM Clay & Prototyping Inquiry*\n• *Build Your Studio With Us*\n• *Studio Address & Contact Us*\n• *Careers / Internships*\n• *Talk to Mentor* (+91 73859 33321)',
  },
];

/**
 * Persistent configuration for the WhatsApp AI Chatbot & FAQ automation engine.
 */
export class WhatsAppBotConfig
  extends Model<WhatsAppBotConfigAttributes, WhatsAppBotConfigCreationAttributes>
  implements WhatsAppBotConfigAttributes {
  declare id: string;
  declare isEnabled: boolean;
  declare provider: WaBotProvider;
  declare apiKey: string | null;
  declare modelName: string;
  declare systemPrompt: string;
  declare includeCourseCatalog: boolean;
  declare fallbackMessage: string;
  declare maxContextMessages: number;
  declare handoffKeywords: string[];
  declare pausedPhones: string[];
  declare quickReplies: WaQuickReplyRule[];

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

WhatsAppBotConfig.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_enabled',
    },
    provider: {
      type: DataTypes.ENUM('gemini', 'openai', 'rule_based'),
      allowNull: false,
      defaultValue: 'rule_based',
    },
    apiKey: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'api_key',
    },
    modelName: {
      type: DataTypes.STRING(128),
      allowNull: false,
      defaultValue: 'gemini-2.5-flash',
      field: 'model_name',
    },
    systemPrompt: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: DEFAULT_BOT_SYSTEM_PROMPT,
      field: 'system_prompt',
    },
    includeCourseCatalog: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'include_course_catalog',
    },
    fallbackMessage: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue:
        'Thank you for messaging 2NOMADS Studio & Academy! Our design mentor desk (+91 73859 33321) has received your message and will reply shortly. Explore courses & studio work at https://2nomadstudio.com',
      field: 'fallback_message',
    },
    maxContextMessages: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 8,
      field: 'max_context_messages',
    },
    handoffKeywords: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: ['human', 'agent', 'call me', 'talk to mentor', 'speak to someone'],
      field: 'handoff_keywords',
    },
    pausedPhones: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
      field: 'paused_phones',
    },
    quickReplies: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: DEFAULT_BOT_QUICK_REPLIES,
      field: 'quick_replies',
    },
  },
  {
    sequelize,
    tableName: 'whatsapp_bot_configs',
    modelName: 'WhatsAppBotConfig',
  }
);
