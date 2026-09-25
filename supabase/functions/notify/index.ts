// notify — push notifications for new applications and chat messages (T14).
//
// Called by two Supabase Database Webhooks (Dashboard → Database → Webhooks),
// on INSERT into public.interests and public.messages. Each POSTs
//   { type: 'INSERT', table, schema, record, old_record }.
//
// Auth: webhooks carry no user JWT, so verify_jwt is off for this function
// (supabase/config.toml) and the x-webhook-secret header must match the
// NOTIFY_WEBHOOK_SECRET secret instead. The service-role key only ever comes
// from this function's environment.
//
// Push texts are built here, in Turkish: the audience is Turkish and the
// recipient's phone language isn't known server-side.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo accepts at most 100 messages per request. */
const EXPO_BATCH_SIZE = 100;
/** Must match CHANNEL_ID in src/lib/push.ts. */
const ANDROID_CHANNEL_ID = 'default';
const PREVIEW_MAX = 100;
const GIG_TITLE_MAX = 60;
const NAME_FALLBACK = 'Bir kullanıcı';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const WEBHOOK_SECRET = Deno.env.get('NOTIFY_WEBHOOK_SECRET') ?? '';
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN') ?? ''; // optional

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false, autoRefreshToken: false } },
);

interface WebhookPayload {
  type?: string;
  table?: string;
  schema?: string;
  record?: Record<string, unknown> | null;
}

interface Push {
  recipientId: string;
  senderId: string;
  title: string;
  body: string;
  /** Read by parseTarget() in src/lib/push.ts to open the right screen. */
  data: Record<string, string>;
}

interface ExpoTicket {
  status?: string;
  message?: string;
  details?: { error?: string; expoPushToken?: string };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Compares in time that depends only on the secret's length, not on where they differ. */
function timingSafeEqual(given: string, secret: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) {
    diff |= (i < a.length ? a[i] : 0) ^ b[i];
  }
  return diff === 0;
}

function uuid(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value : null;
}

function nonEmpty(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/** Collapses whitespace and cuts at `max` characters (by code point, so emoji stay whole). */
function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  const chars = Array.from(clean);
  return chars.length <= max ? clean : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

async function profileName(userId: string): Promise<string> {
  const { data, error } = await admin
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return nonEmpty(data?.full_name) ?? NAME_FALLBACK;
}

/** interests INSERT → the gig's business. */
async function interestPush(record: Record<string, unknown>): Promise<Push | null> {
  const gigId = uuid(record.gig_id);
  const freelancerId = uuid(record.freelancer_id);
  if (!gigId || !freelancerId) return null;

  const { data: gig, error } = await admin
    .from('gigs')
    .select('id, title, business_id')
    .eq('id', gigId)
    .maybeSingle();
  if (error) throw error;
  const businessId = uuid(gig?.business_id);
  const gigTitle = nonEmpty(gig?.title);
  if (!businessId || !gigTitle) return null;

  const freelancerName = await profileName(freelancerId);
  return {
    recipientId: businessId,
    senderId: freelancerId,
    title: 'Yeni başvuru',
    // The name stands alone with no suffix attached, so vowel harmony never
    // has to match an arbitrary name ("Ayşe'nin" vs "Murat'ın").
    body: `${freelancerName} “${truncate(gigTitle, GIG_TITLE_MAX)}” ilanına başvurdu`,
    data: { type: 'interest', recipientId: businessId, gigId, gigTitle },
  };
}

/** messages INSERT → the other participant of the conversation. */
async function messagePush(record: Record<string, unknown>): Promise<Push | null> {
  const conversationId = uuid(record.conversation_id);
  const senderId = uuid(record.sender_id);
  const content = nonEmpty(record.content);
  if (!conversationId || !senderId || !content) return null;

  const { data: conversation, error } = await admin
    .from('conversations')
    .select('id, gig_id, business_id, freelancer_id')
    .eq('id', conversationId)
    .maybeSingle();
  if (error) throw error;
  if (!conversation) return null;

  const businessId = uuid(conversation.business_id);
  const freelancerId = uuid(conversation.freelancer_id);
  const recipientId =
    senderId === businessId ? freelancerId : senderId === freelancerId ? businessId : null;
  if (!recipientId) return null;

  const { data: gig, error: gigError } = await admin
    .from('gigs')
    .select('title')
    .eq('id', conversation.gig_id)
    .maybeSingle();
  if (gigError) throw gigError;
  const gigTitle = nonEmpty(gig?.title) ?? 'Nar';

  const senderName = await profileName(senderId);
  return {
    recipientId,
    senderId,
    title: senderName,
    body: truncate(content, PREVIEW_MAX),
    data: {
      type: 'message',
      recipientId,
      conversationId,
      gigTitle,
      otherPartyId: senderId,
      otherPartyName: senderName,
    },
  };
}

/** Deleted accounts get nothing. */
async function recipientDeleted(recipientId: string): Promise<boolean> {
  // select('*') rather than naming deleted_at: until T08's migration adds the
  // column, naming it would make every push fail.
  const { data, error } = await admin
    .from('profiles')
    .select('*')
    .eq('id', recipientId)
    .maybeSingle();
  if (error) throw error;
  return !data || data.deleted_at != null;
}

/** Either side blocked the other (public.blocks from T12). */
async function eitherBlocked(a: string, b: string): Promise<boolean> {
  const { data, error } = await admin
    .from('blocks')
    .select('blocker_id')
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`)
    .limit(1);
  if (error) {
    // T12 creates public.blocks later; until then nobody can have blocked
    // anyone. Any other error fails closed (the caller skips the push).
    if (error.code === 'PGRST205' || error.code === '42P01') return false;
    throw error;
  }
  return (data ?? []).length > 0;
}

async function recipientTokens(recipientId: string): Promise<string[]> {
  const { data, error } = await admin
    .from('push_tokens')
    .select('token')
    .eq('user_id', recipientId);
  if (error) throw error;
  return (data ?? [])
    .map((row: { token?: unknown }) => nonEmpty(row.token))
    .filter((token: string | null): token is string => token !== null);
}

/** Sends to every token; returns the ones Expo says no longer exist. */
async function sendExpo(tokens: string[], push: Push): Promise<{ sent: number; stale: string[] }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${EXPO_ACCESS_TOKEN}`;

  let sent = 0;
  const stale: string[] = [];
  for (let i = 0; i < tokens.length; i += EXPO_BATCH_SIZE) {
    const batch = tokens.slice(i, i + EXPO_BATCH_SIZE);
    const messages = batch.map((to) => ({
      to,
      title: push.title,
      body: push.body,
      data: push.data,
      sound: 'default',
      priority: 'high',
      channelId: ANDROID_CHANNEL_ID,
    }));
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
    });
    const result = await res.json().catch(() => null);
    const tickets: unknown = result?.data;
    if (!res.ok || !Array.isArray(tickets)) {
      console.error('expo push request failed', res.status, JSON.stringify(result?.errors ?? null));
      continue;
    }
    tickets.forEach((ticket: ExpoTicket, index: number) => {
      if (ticket?.status === 'ok') {
        sent++;
      } else if (ticket?.details?.error === 'DeviceNotRegistered') {
        stale.push(ticket.details.expoPushToken ?? batch[index]);
      } else {
        console.error('expo push ticket error', ticket?.details?.error ?? ticket?.message ?? 'unknown');
      }
    });
  }
  return { sent, stale };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  if (!WEBHOOK_SECRET) {
    console.error('NOTIFY_WEBHOOK_SECRET is not set; refusing every request');
    return json({ error: 'unauthorized' }, 401);
  }
  if (!timingSafeEqual(req.headers.get('x-webhook-secret') ?? '', WEBHOOK_SECRET)) {
    return json({ error: 'unauthorized' }, 401);
  }

  let payload: WebhookPayload;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const record = payload?.record;
  if (payload?.type !== 'INSERT' || payload.schema !== 'public' || !record) {
    return json({ skipped: 'not an insert' });
  }

  try {
    const push =
      payload.table === 'interests'
        ? await interestPush(record)
        : payload.table === 'messages'
          ? await messagePush(record)
          : null;
    if (!push || push.recipientId === push.senderId) return json({ skipped: 'nothing to send' });

    if (await recipientDeleted(push.recipientId)) return json({ skipped: 'recipient deleted' });
    if (await eitherBlocked(push.recipientId, push.senderId)) return json({ skipped: 'blocked' });

    const tokens = await recipientTokens(push.recipientId);
    if (tokens.length === 0) return json({ skipped: 'no tokens' });

    const { sent, stale } = await sendExpo(tokens, push);
    if (stale.length > 0) {
      const { error } = await admin.from('push_tokens').delete().in('token', stale);
      if (error) console.error('stale token cleanup failed', error.message);
    }
    return json({ sent, removed: stale.length });
  } catch (err) {
    // Never log the payload: it carries message content.
    const message = err instanceof Error ? err.message : (err as { message?: string })?.message;
    console.error('notify failed', message ?? 'unknown error');
    return json({ error: 'internal error' }, 500);
  }
});
