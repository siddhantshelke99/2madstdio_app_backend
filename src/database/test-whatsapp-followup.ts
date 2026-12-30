import assert from 'node:assert/strict';
import {
  FollowUpMessage,
  isOptOutMessage,
  isWithinFollowUpHours,
  selectFollowUpLeads,
} from '../services/whatsapp-followup.rules';

const now = new Date('2026-12-30T06:30:00Z'); // 12:00 in India
const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);
const msg = (
  direction: 'inbound' | 'outbound',
  h: number,
  extra: Partial<FollowUpMessage> = {}
): FollowUpMessage => ({
  phoneNumber: '910000000001',
  contactName: direction === 'inbound' ? 'Test Lead' : null,
  direction,
  status: direction === 'inbound' ? 'received' : 'read',
  timestamp: hoursAgo(h),
  ...extra,
});
const pick = (messages: FollowUpMessage[], excluded: string[] = []) =>
  selectFollowUpLeads(messages, new Set(excluded), now);

const run = () => {
  const quiet = [msg('inbound', 31), msg('outbound', 30)];
  assert.deepEqual(pick(quiet), [{ phoneNumber: '910000000001', contactName: 'Test Lead' }]);

  assert.equal(pick([msg('inbound', 24), msg('outbound', 23)]).length, 0, 'too soon');
  assert.equal(pick([msg('inbound', 100), msg('outbound', 99)]).length, 0, 'old backlog');
  assert.equal(pick([...quiet, msg('inbound', 2)]).length, 0, 'they replied');
  assert.equal(pick([msg('outbound', 30)]).length, 0, 'never wrote to us');
  assert.equal(pick([msg('inbound', 31), msg('outbound', 30, { status: 'failed' })]).length, 0);
  assert.equal(pick([msg('inbound', 31), msg('outbound', 30, { campaignId: 'c1' })]).length, 0);
  assert.equal(pick(quiet, ['910000000001']).length, 0, 'opted out, manual or enrolled');

  const followUp = { metadata: { automationEvent: 'followup_24h' } };
  assert.equal(pick([...quiet, msg('outbound', 1, followUp)]).length, 0, 'only one follow-up');
  assert.equal(
    pick([...quiet, msg('outbound', 1, { ...followUp, status: 'failed' })]).length,
    0,
    'a failed follow-up is not retried'
  );
  assert.equal(
    pick([msg('inbound', 60), msg('outbound', 59), msg('outbound', 40, followUp), msg('inbound', 31), msg('outbound', 30)]).length,
    1,
    'a new silence gets its own follow-up'
  );

  assert.equal(isWithinFollowUpHours(new Date('2026-12-30T04:29:00Z')), false); // 9:59
  assert.equal(isWithinFollowUpHours(new Date('2026-12-30T04:30:00Z')), true); // 10:00
  assert.equal(isWithinFollowUpHours(new Date('2026-12-30T13:30:00Z')), false); // 19:00

  for (const word of ['STOP', ' stop. ', 'Unsubscribe', 'opt out']) assert.ok(isOptOutMessage(word));
  for (const text of ['Where is the bus stop?', 'Hi', 'stop by tomorrow']) {
    assert.ok(!isOptOutMessage(text));
  }

  console.log('WhatsApp follow-up tests passed');
};

run();
