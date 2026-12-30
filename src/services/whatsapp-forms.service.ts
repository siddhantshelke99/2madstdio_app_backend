import { WhatsAppForm, WhatsAppFormField } from '../models/WhatsAppForm';
import { WhatsAppFormSubmission } from '../models/WhatsAppFormSubmission';
import { whatsappService } from './whatsapp.service';

const DEFAULT_FORMS: Array<{
  name: string;
  title: string;
  description: string;
  ctaText: string;
  targetType: 'inquiry' | 'registration' | 'custom';
  fields: WhatsAppFormField[];
}> = [
  {
    name: 'academy_enrollment_flow',
    title: 'Academy Enrollment Form',
    description: 'Collect student name, email, preferred course, and batch mode inside WhatsApp.',
    ctaText: 'Enroll Now',
    targetType: 'registration',
    fields: [
      { name: 'full_name', label: 'Full Name', type: 'text', required: true },
      { name: 'email', label: 'Email Address', type: 'email', required: true },
      {
        name: 'course',
        label: 'Program',
        type: 'select',
        required: true,
        options: ['Season 01: Concept to Prototype', 'Automotive Clay Modeling', '3D Laser Scanning & CAD'],
      },
      {
        name: 'mode',
        label: 'Preferred Mode',
        type: 'select',
        required: true,
        options: ['Offline (Pune Studio)', 'Hybrid', 'Online'],
      },
    ],
  },
  {
    name: 'studio_project_inquiry_flow',
    title: 'Studio OEM Project Inquiry',
    description: 'Capture vehicle type, scale, scope (clay, 3D scan, CAD, prototype), and timeline.',
    ctaText: 'Submit Brief',
    targetType: 'inquiry',
    fields: [
      { name: 'company_name', label: 'Company / OEM Name', type: 'text', required: true },
      { name: 'contact_name', label: 'Your Name', type: 'text', required: true },
      {
        name: 'scope',
        label: 'Project Scope',
        type: 'select',
        required: true,
        options: ['1:4 / 1:1 Clay Modeling', 'Running / Show Prototype', '3D Laser Scanning & Class-A CAD'],
      },
      { name: 'notes', label: 'Project Notes & Timeline', type: 'textarea', required: false },
    ],
  },
];

export class WhatsAppFormsService {
  private initPromise: Promise<void> | null = null;

  async ensureTables(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        await WhatsAppForm.sync();
        await WhatsAppFormSubmission.sync();
        for (const item of DEFAULT_FORMS) {
          await WhatsAppForm.findOrCreate({
            where: { name: item.name },
            defaults: item,
          });
        }
      })();
    }
    return this.initPromise;
  }

  async listForms(): Promise<WhatsAppForm[]> {
    await this.ensureTables();
    return WhatsAppForm.findAll({ order: [['createdAt', 'DESC']] });
  }

  async getFormById(id: string): Promise<WhatsAppForm | null> {
    await this.ensureTables();
    return WhatsAppForm.findByPk(id);
  }

  async createForm(input: {
    name: string;
    title: string;
    description: string;
    metaFlowId?: string | null;
    ctaText?: string;
    targetType?: 'inquiry' | 'registration' | 'custom';
    fields?: WhatsAppFormField[];
  }): Promise<WhatsAppForm> {
    await this.ensureTables();
    return WhatsAppForm.create({
      name: input.name,
      title: input.title,
      description: input.description,
      metaFlowId: input.metaFlowId || null,
      ctaText: input.ctaText || 'Open Form',
      targetType: input.targetType || 'inquiry',
      fields: input.fields || [],
      isPublished: true,
    });
  }

  async updateForm(
    id: string,
    patch: Partial<{
      title: string;
      description: string;
      metaFlowId: string | null;
      ctaText: string;
      isPublished: boolean;
      fields: WhatsAppFormField[];
    }>
  ): Promise<WhatsAppForm | null> {
    await this.ensureTables();
    const form = await WhatsAppForm.findByPk(id);
    if (!form) return null;
    await form.update(patch);
    return form;
  }

  async listSubmissions(formId?: string): Promise<WhatsAppFormSubmission[]> {
    await this.ensureTables();
    return WhatsAppFormSubmission.findAll({
      where: formId ? { formId } : undefined,
      order: [['submittedAt', 'DESC']],
      limit: 200,
    });
  }

  async recordWebhookSubmission(input: {
    phoneNumber: string;
    contactName?: string | null;
    flowToken?: string | null;
    payload: Record<string, any>;
  }): Promise<WhatsAppFormSubmission> {
    await this.ensureTables();
    const phone = whatsappService.normalizePhoneNumber(input.phoneNumber);

    let matchedForm: WhatsAppForm | null = null;
    if (input.flowToken && input.flowToken.includes(':')) {
      const formId = input.flowToken.split(':')[0];
      matchedForm = await WhatsAppForm.findByPk(formId).catch(() => null);
    }

    const sub = await WhatsAppFormSubmission.create({
      formId: matchedForm?.id || null,
      flowToken: input.flowToken || null,
      phoneNumber: phone,
      contactName: input.contactName || null,
      payload: input.payload,
      submittedAt: new Date(),
    });

    if (matchedForm) {
      await matchedForm.update({ submissionCount: matchedForm.submissionCount + 1 });
    }

    return sub;
  }
}

export const whatsappFormsService = new WhatsAppFormsService();
