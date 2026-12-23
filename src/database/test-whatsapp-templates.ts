import assert from 'node:assert/strict';
import {
  buildTemplateComponents,
  extractBodyPlaceholders,
  MetaTemplateRecord,
  sanitizeTemplateParam,
} from '../services/whatsapp.service';
import { formatWebhookStatusError } from '../controllers/webhook.controller';
import {
  DEFAULT_BOT_QUICK_REPLIES,
  DEFAULT_BOT_SYSTEM_PROMPT,
} from '../models/WhatsAppBotConfig';
import {
  resolveCampaignMessageTokens,
  resolveRecipientGreetingName,
} from '../services/whatsapp-campaign.service';

const run = () => {
  // 1. Image-header positional template (e.g. nomads_christmas_greetings)
  const christmasTemplate: MetaTemplateRecord = {
    id: '1',
    name: 'nomads_christmas_greetings',
    status: 'APPROVED',
    category: 'MARKETING',
    language: 'en',
    parameter_format: 'POSITIONAL',
    components: [
      { type: 'HEADER', format: 'IMAGE' },
      { type: 'BODY', text: 'Merry Christmas, {{1}}!' },
      { type: 'FOOTER', text: '2NOMADS Studio & Academy' },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Explore', url: 'https://2nomadstudio.com/' }] },
    ],
  };

  const missingImage = buildTemplateComponents('nomads_christmas_greetings', christmasTemplate, ['Aarav']);
  assert.ok(missingImage.error?.includes('requires a header image URL'));

  const validImagePayload = buildTemplateComponents(
    'nomads_christmas_greetings',
    christmasTemplate,
    ['Aarav\n\t  '],
    { id: 'media_123' }
  );
  assert.equal(validImagePayload.error, undefined);
  assert.deepEqual(validImagePayload.components, [
    { type: 'header', parameters: [{ type: 'image', image: { id: 'media_123' } }] },
    { type: 'body', parameters: [{ type: 'text', text: 'Aarav' }] },
  ]);

  // 2. Named parameter template created in Meta WhatsApp Manager
  const namedTemplate: MetaTemplateRecord = {
    id: '2',
    name: 'nomads_workshop_invite',
    status: 'APPROVED',
    category: 'MARKETING',
    language: 'en_US',
    parameter_format: 'NAMED',
    components: [
      { type: 'HEADER', format: 'TEXT', text: '2NOMADS Workshop' },
      { type: 'BODY', text: 'Hello {{customer_name}}, welcome to {{program_name}}!' },
    ],
  };

  const extracted = extractBodyPlaceholders(namedTemplate);
  assert.equal(extracted.format, 'NAMED');
  assert.deepEqual(extracted.names, ['customer_name', 'program_name']);

  const namedPayload = buildTemplateComponents(
    'nomads_workshop_invite',
    namedTemplate,
    ['Siddhant', 'Clay Modeling']
  );
  assert.equal(namedPayload.error, undefined);
  assert.deepEqual(namedPayload.components, [
    {
      type: 'body',
      parameters: [
        { type: 'text', parameter_name: 'customer_name', text: 'Siddhant' },
        { type: 'text', parameter_name: 'program_name', text: 'Clay Modeling' },
      ],
    },
  ]);

  // 3. Text-header template should ignore stray headerImage and enforce body param count
  const tourTemplate: MetaTemplateRecord = {
    id: '3',
    name: 'nomads_studio_tour_invite',
    status: 'APPROVED',
    category: 'MARKETING',
    language: 'en',
    parameter_format: 'POSITIONAL',
    components: [
      { type: 'HEADER', format: 'TEXT', text: '2NOMADS Studio Walkthrough' },
      { type: 'BODY', text: 'Hello {{1}}, visit us for {{2}}.' },
    ],
  };

  const missingParam = buildTemplateComponents('nomads_studio_tour_invite', tourTemplate, ['Aarav']);
  assert.ok(missingParam.error?.includes('expects 2 non-empty body parameter(s)'));

  const validTour = buildTemplateComponents(
    'nomads_studio_tour_invite',
    tourTemplate,
    ['Aarav', 'Season 01'],
    { id: 'ignored_img' }
  );
  assert.equal(validTour.error, undefined);
  assert.deepEqual(validTour.components, [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: 'Aarav' },
        { type: 'text', text: 'Season 01' },
      ],
    },
  ]);

  // 4. Parameter sanitization removes newlines, tabs, and 5+ consecutive spaces
  assert.equal(sanitizeTemplateParam('Hello\n\tworld     test'), 'Hello world    test');

  // 5. Missing contact name falls back to "Dear" without duplicating "Dear Dear"
  assert.deepEqual(resolveRecipientGreetingName(''), {
    displayName: 'Dear',
    hasCustomName: false,
  });
  assert.deepEqual(resolveRecipientGreetingName('  N/A '), {
    displayName: 'Dear',
    hasCustomName: false,
  });
  assert.deepEqual(resolveRecipientGreetingName('Aarav'), {
    displayName: 'Aarav',
    hasCustomName: true,
  });
  assert.equal(
    resolveCampaignMessageTokens('Hello {{name}}, welcome!', {
      recipientName: '',
      phoneNumber: '919876543210',
    }),
    'Hello Dear, welcome!'
  );
  assert.equal(
    resolveCampaignMessageTokens('Dear {{name}}, welcome!', {
      recipientName: '',
      phoneNumber: '919876543210',
    }),
    'Dear, welcome!'
  );
  assert.equal(
    resolveCampaignMessageTokens('Dear {{name}}, welcome!', {
      recipientName: 'Rohan',
      phoneNumber: '919876543210',
    }),
    'Dear Rohan, welcome!'
  );

  // 6. WhatsApp bot default auto-replies & prompt must never expose fee pricing
  assert.ok(!/₹|\bINR\b|65,000|75,000|60,000|45,000|85,000|1,20,000/i.test(DEFAULT_BOT_SYSTEM_PROMPT));
  assert.ok(DEFAULT_BOT_SYSTEM_PROMPT.includes('https://2nomadstudio.com/contact'));
  for (const rule of DEFAULT_BOT_QUICK_REPLIES) {
    assert.ok(
      !/₹|\bINR\b|65,000|75,000|60,000|45,000|85,000|1,20,000|Courses & Fees/i.test(
        `${rule.label ?? ''} ${rule.reply}`
      ),
      `Unexpected fee/pricing text in quick reply "${rule.label}"`
    );
  }
  const coursesRule = DEFAULT_BOT_QUICK_REPLIES.find((r) =>
    r.keywords.includes('course')
  );
  assert.ok(coursesRule, 'Expected default courses quick reply rule');
  assert.ok(coursesRule.reply.includes('https://2nomadstudio.com/contact'));
  assert.ok(coursesRule.reply.includes('+91 73859 33321'));

  // 7. Webhook status errors preserve Meta code & non-duplicate details
  assert.equal(formatWebhookStatusError(null), null);
  assert.equal(
    formatWebhookStatusError({
      code: 131049,
      title: 'This message was not delivered to maintain healthy ecosystem engagement.',
      message: 'This message was not delivered to maintain healthy ecosystem engagement.',
      error_data: {
        details: 'This message was not delivered to maintain healthy ecosystem engagement.',
      },
    }),
    '(#131049) This message was not delivered to maintain healthy ecosystem engagement.'
  );
  assert.equal(
    formatWebhookStatusError({
      code: 131047,
      title: 'Re-engagement message',
      error_data: {
        details: 'More than 24 hours have passed since the customer last replied.',
      },
    }),
    '(#131047) Re-engagement message — More than 24 hours have passed since the customer last replied.'
  );

  console.log('✅ All backend WhatsApp template & auto-reply tests passed.');
};

run();
