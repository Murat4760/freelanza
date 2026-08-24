import { supabase } from './supabase';

/**
 * Creates the conversation row for a freelancer/gig match if it doesn't
 * already exist. Safe to call repeatedly — RLS (conversations_ins_freelancer_
 * matched) requires a matching `interests` row to already exist, and the
 * unique (gig_id, freelancer_id) constraint makes this a no-op on conflict.
 */
export async function ensureConversation(
  gigId: string,
  businessId: string,
  freelancerId: string
): Promise<void> {
  await supabase
    .from('conversations')
    .upsert(
      { gig_id: gigId, business_id: businessId, freelancer_id: freelancerId },
      { onConflict: 'gig_id,freelancer_id', ignoreDuplicates: true }
    );
}
