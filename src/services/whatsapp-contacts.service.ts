import { Student } from '../models/Student';
import { Inquiry } from '../models/Inquiry';
import { WhatsAppMessage } from '../models/WhatsAppMessage';
import { WhatsAppContact } from '../models/WhatsAppContact';
import { whatsappService } from './whatsapp.service';

export interface UnifiedWhatsAppContact {
  phoneNumber: string;
  name: string;
  sources: Array<'student' | 'inquiry' | 'chat' | 'manual'>;
  crmDetail: string | null;
  tags: string[];
  notes: string | null;
  optedOut: boolean;
  totalMessages: number;
  lastMessageAt: Date | null;
}

export class WhatsAppContactsService {
  private ensurePromise: Promise<void> | null = null;

  async ensureTable(): Promise<void> {
    if (!this.ensurePromise) {
      this.ensurePromise = WhatsAppContact.sync().then(() => undefined);
    }
    return this.ensurePromise;
  }

  async listContacts(params: { search?: string; filter?: string } = {}): Promise<UnifiedWhatsAppContact[]> {
    await this.ensureTable();

    const [students, inquiries, messages, savedContacts] = await Promise.all([
      Student.findAll({ attributes: ['fullName', 'phone', 'whatsappNumber', 'status'] }),
      Inquiry.findAll({ attributes: ['name', 'phone', 'type', 'status'] }),
      WhatsAppMessage.findAll({
        attributes: ['phoneNumber', 'contactName', 'timestamp'],
        order: [['timestamp', 'DESC']],
        limit: 5000,
      }),
      WhatsAppContact.findAll(),
    ]);

    const map = new Map<string, UnifiedWhatsAppContact>();

    const getOrCreate = (rawPhone: string, fallbackName?: string | null): UnifiedWhatsAppContact | null => {
      const normalized = whatsappService.normalizePhoneNumber(rawPhone);
      if (!normalized || normalized.length < 8) return null;
      let entry = map.get(normalized);
      if (!entry) {
        entry = {
          phoneNumber: normalized,
          name: (fallbackName || '').trim() || `+${normalized}`,
          sources: [],
          crmDetail: null,
          tags: [],
          notes: null,
          optedOut: false,
          totalMessages: 0,
          lastMessageAt: null,
        };
        map.set(normalized, entry);
      } else if (entry.name.startsWith('+') && fallbackName && !fallbackName.startsWith('+')) {
        entry.name = fallbackName.trim();
      }
      return entry;
    };

    for (const s of students) {
      const entry = getOrCreate(s.whatsappNumber || s.phone, s.fullName);
      if (!entry) continue;
      if (!entry.sources.includes('student')) entry.sources.push('student');
      entry.crmDetail = `Student (${s.status})`;
    }

    for (const inq of inquiries) {
      const entry = getOrCreate(inq.phone, inq.name);
      if (!entry) continue;
      if (!entry.sources.includes('inquiry')) entry.sources.push('inquiry');
      if (!entry.crmDetail) entry.crmDetail = `Inquiry (${inq.type})`;
    }

    for (const m of messages) {
      const entry = getOrCreate(m.phoneNumber, m.contactName);
      if (!entry) continue;
      if (!entry.sources.includes('chat')) entry.sources.push('chat');
      entry.totalMessages += 1;
      if (!entry.lastMessageAt || new Date(m.timestamp) > entry.lastMessageAt) {
        entry.lastMessageAt = new Date(m.timestamp);
      }
    }

    for (const c of savedContacts) {
      const entry = getOrCreate(c.phoneNumber, c.name);
      if (!entry) continue;
      if (entry.sources.length === 0) entry.sources.push('manual');
      if (c.name) entry.name = c.name;
      entry.tags = Array.isArray(c.tags) ? c.tags : [];
      entry.notes = c.notes || null;
      entry.optedOut = Boolean(c.optedOut);
    }

    let list = Array.from(map.values());

    if (params.filter && params.filter !== 'all') {
      if (params.filter === 'opted_out') {
        list = list.filter((c) => c.optedOut);
      } else {
        list = list.filter((c) => c.sources.includes(params.filter as any));
      }
    }

    if (params.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phoneNumber.includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q)) ||
          (c.notes || '').toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      const ta = a.lastMessageAt ? a.lastMessageAt.getTime() : 0;
      const tb = b.lastMessageAt ? b.lastMessageAt.getTime() : 0;
      if (tb !== ta) return tb - ta;
      return a.name.localeCompare(b.name);
    });

    return list;
  }

  async upsertContact(input: {
    phoneNumber: string;
    name?: string | null;
    tags?: string[];
    notes?: string | null;
    optedOut?: boolean;
  }): Promise<WhatsAppContact> {
    await this.ensureTable();
    const phone = whatsappService.normalizePhoneNumber(input.phoneNumber);

    const [record, created] = await WhatsAppContact.findOrCreate({
      where: { phoneNumber: phone },
      defaults: {
        phoneNumber: phone,
        name: input.name || null,
        tags: input.tags || [],
        notes: input.notes || null,
        optedOut: Boolean(input.optedOut),
        optedOutAt: input.optedOut ? new Date() : null,
      },
    });

    if (!created) {
      await record.update({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.optedOut !== undefined
          ? {
              optedOut: input.optedOut,
              optedOutAt: input.optedOut ? new Date() : null,
            }
          : {}),
      });
    }

    return record;
  }

  async getOptedOutSet(): Promise<Set<string>> {
    await this.ensureTable();
    const rows = await WhatsAppContact.findAll({
      where: { optedOut: true },
      attributes: ['phoneNumber'],
    });
    return new Set(rows.map((r) => r.phoneNumber));
  }
}

export const whatsappContactsService = new WhatsAppContactsService();
