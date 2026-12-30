export const FOLLOW_UP_EVENT = 'followup_24h';
export const FOLLOW_UP_LOOKBACK_DAYS = 30;

const HOUR_MS = 60 * 60 * 1000;
const MIN_QUIET_MS = 24 * HOUR_MS;
/** Older silences are left alone, so switching the rule on never messages a backlog. */
const MAX_QUIET_MS = 72 * HOUR_MS;
const IST_OFFSET_MS = 5.5 * HOUR_MS;

export interface FollowUpMessage {
  phoneNumber: string;
  contactName?: string | null;
  direction: 'inbound' | 'outbound';
  status: string;
  campaignId?: string | null;
  metadata?: Record<string, any> | null;
  timestamp: Date;
}

export interface FollowUpLead {
  phoneNumber: string;
  contactName?: string;
}

/** 10:00 to 19:00 in India, whatever the server's own time zone is. */
export function isWithinFollowUpHours(now: Date): boolean {
  const hour = new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
  return hour >= 10 && hour < 19;
}

export function isOptOutMessage(body: string): boolean {
  return /^(stop|unsubscribe|opt[\s-]?out)[.!]*$/i.test(body.trim());
}

/**
 * Picks people who wrote to us, got a reply, and have been quiet for 24 to 72 hours since.
 * Each silence gets one follow-up at most. Broadcasts and other automatic sends do not count
 * as a reply. Messages must be in time order.
 */
export function selectFollowUpLeads(
  messages: FollowUpMessage[],
  excludedPhones: Set<string>,
  now: Date
): FollowUpLead[] {
  const byPhone = new Map<string, FollowUpMessage[]>();
  for (const m of messages) {
    const list = byPhone.get(m.phoneNumber);
    if (list) list.push(m);
    else byPhone.set(m.phoneNumber, [m]);
  }

  const leads: FollowUpLead[] = [];
  for (const [phoneNumber, thread] of byPhone) {
    if (excludedPhones.has(phoneNumber)) continue;

    const lastInbound = thread.map((m) => m.direction).lastIndexOf('inbound');
    if (lastInbound === -1) continue;

    const sinceInbound = thread.slice(lastInbound + 1);
    if (sinceInbound.some((m) => m.metadata?.automationEvent === FOLLOW_UP_EVENT)) continue;

    const replies = sinceInbound.filter(
      (m) => m.status !== 'failed' && !m.campaignId && !m.metadata?.automationEvent
    );
    const lastReply = replies[replies.length - 1];
    if (!lastReply) continue;

    const quietMs = now.getTime() - lastReply.timestamp.getTime();
    if (quietMs < MIN_QUIET_MS || quietMs > MAX_QUIET_MS) continue;

    const name = [...thread].reverse().find((m) => m.direction === 'inbound' && m.contactName);
    leads.push({ phoneNumber, contactName: name?.contactName || undefined });
  }
  return leads;
}
