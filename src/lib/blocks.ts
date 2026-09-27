import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export type ReportCategory = 'spam' | 'harassment' | 'inappropriate' | 'scam' | 'other';

/** Same values, same order as the reports.category CHECK. */
export const REPORT_CATEGORIES: readonly ReportCategory[] = [
  'spam',
  'harassment',
  'inappropriate',
  'scam',
  'other',
];

export const REPORT_REASON_MAX = 500;

export interface BlockState {
  /** the caller blocked this person (so the caller can unblock) */
  iBlocked: boolean;
  /** either side blocked the other: no messages either way */
  blocked: boolean;
}

const NOT_BLOCKED: BlockState = { iBlocked: false, blocked: false };

/**
 * Block state between the signed-in user and `otherId`. The caller only sees
 * their own `blocks` rows, so "they blocked me" comes from is_blocked_with().
 * Stays "not blocked" if the lookup fails: the database still refuses the
 * message, this only decides what the screen shows.
 */
export function useBlockState(otherId: string | null) {
  const [state, setState] = useState<BlockState>(NOT_BLOCKED);

  const refresh = useCallback(async (): Promise<void> => {
    if (!otherId) return;
    const [mine, either] = await Promise.all([
      supabase.from('blocks').select('blocked_id').eq('blocked_id', otherId).maybeSingle(),
      supabase.rpc('is_blocked_with', { p_other: otherId }),
    ]);
    if (mine.error || either.error) return;
    const iBlocked = !!mine.data;
    setState({ iBlocked, blocked: iBlocked || either.data === true });
  }, [otherId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh, setState };
}

export async function blockUser(myId: string, otherId: string) {
  const { error } = await supabase.from('blocks').insert({ blocker_id: myId, blocked_id: otherId });
  // Already blocked (e.g. from another screen): the intended end state.
  return error && error.code !== '23505' ? error : null;
}

export async function unblockUser(myId: string, otherId: string) {
  const { error } = await supabase
    .from('blocks')
    .delete()
    .eq('blocker_id', myId)
    .eq('blocked_id', otherId);
  return error;
}

/** Write-only table: no row comes back (the reporter can't read reports). */
export async function reportUser(
  myId: string,
  otherId: string,
  category: ReportCategory,
  reason: string | null
) {
  const { error } = await supabase.from('reports').insert({
    reporter_id: myId,
    reported_user_id: otherId,
    category,
    reason,
  });
  return error;
}
