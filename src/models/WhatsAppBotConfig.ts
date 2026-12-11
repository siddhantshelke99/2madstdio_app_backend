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
   - Hands-on studio courses with real tools, armatures, and Chavant styling clay.
   - Flagship: Master Classes Season 01 (Oneaxi EV Scooter from concept to running prototype).
   - Detailed course durations, modes, and fees are injected below from the live catalog.

3. Build Your Own Design Studio Kit (https://2nomadstudio.com/build-your-studio):
   - Turnkey clay & automotive design studio setup for universities, design institutes, and R&D teams covering 52 equipment items across 7 categories (workbenches, sculpting toolkits, industrial styling clay, warming ovens, CMM bench, 3D blue-light scanners, CNC/FRP workshop gear, and scale demo models).

4. Careers & Apprenticeships (https://2nomadstudio.com/careers):
   - On-site studio roles & apprenticeships in Bhosari, Pune across Clay Modelling, Digital Surfacing, Prototyping, and Academy instruction.

5. Location, Hours & Direct Contacts:
   - Address: MSEI, Plot No. T-153/1, Mahasainik Industrial Estate Rd, opp. Philips company, T Block, Bhosari MIDC, Pune 411026.
   - Hours: Studio Mon–Fri 11:00 AM onwards | Academy Mon–Fri 6:30 PM – 10:00 PM & Sun 11:00 AM – 8:00 PM (Saturday closed).
   - Phone / WhatsApp: +91 73859 33321 | Landline: 020-2712 8267 | Email: dkoren@2nomadstudio.com | Web: https://2nomadstudio.com

Response Guidelines:
- Reply warmly, concisely, and clearly for WhatsApp (keep under 150 words unless a syllabus or detailed breakdown is asked).
- Never invent unverified prices or batch dates outside the provided facts/catalog; invite the user to speak with a mentor at +91 73859 33321 if custom quotes are needed.`;

export const DEFAULT_BOT_QUICK_REPLIES: WaQuickReplyRule[] = [
  {
    label: 'Academy Courses & Fees',
    keywords: ['course', 'courses', 'academy', 'fee', 'fees', 'admission', 'enroll', 'syllabus', 'season', 'oneaxi'],
    reply:
      '🏎️ *2NOMADS Academy — Pune Courses & Fees*\n\n• Transportation Design (12 Wks, Hybrid): ₹65,000\n• Clay Modelling (8 Wks, Offline): ₹75,000\n• Digital Sculpting (10 Wks, Hybrid): ₹60,000\n• 3D Scanning & Reverse Engg (4 Wks): ₹45,000\n• Prototype — Show & Working (12 Wks): ₹85,000\n• Master Classes Season 01 — Oneaxi EV (16 Wks): ₹1,20,000\n\n👉 Apply here: https://2nomadstudio.com/register\n📞 Admissions: +91 73859 33321',
  },
  {
    label: 'Build Your Studio Equipment Kit',
    keywords: ['kit', 'equipment', 'college', 'lab', 'setup', 'build your studio', 'tools', 'furniture'],
    reply:
      '🧰 *Build Your Own Design Studio Kit*\n\nWe supply complete 52-item studio setups for colleges & OEM teams (clay workbenches, rakes/scrapers, Chavant clay, warming ovens, CMM bench, 3D blue-light scanner, CNC/FRP workshop & scale demo models).\n\n👉 Explore & request a kit quote: https://2nomadstudio.com/build-your-studio',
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
      '🛠️ *2NOMADS Studio Division (Strict NDA Bays)*\nTrusted by Classic Legends (BSA/JAWA), Pluto Mobility & Hindustan Motors for 1:4 to 1:1 clay modeling, ±0.02mm 3D laser scanning, Class-A CAD, and running Auto Expo prototypes.\n\nShare your brief here or submit an RFP at https://2nomadstudio.com/contact',
  },
  {
    label: 'Welcome Greeting & Menu',
    keywords: ['hi', 'hello', 'hey', 'hii', 'namaste', 'start', 'menu'],
    reply:
      '👋 Welcome to *2NOMADS Transportation Design Studio & Academy* (Pune)!\n\nHow can we help you today? Reply with:\n• *Courses & Fees* (Clay, Design, CAD, Prototyping)\n• *OEM Clay & Prototyping Quote*\n• *Build Your Studio Kit*\n• *Studio Address & Timings*\n• *Careers / Internships*\n• *Talk to Mentor* (+91 73859 33321)',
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
