import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

// Total unread messages across the user's conversations, for the Messages tab
// badge (T24). One light query (just the unread_count column of
// conversation_summaries, summed here), re-run:
//   - whenever `refreshKey` changes (the caller passes the focused screen, so
//     leaving a chat or switching tabs refreshes it),
//   - when the app comes back to the foreground,
//   - shortly after any realtime message insert the user can see (RLS limits
//     postgres_changes to their own conversations). Debounced, so a burst of
//     messages costs one query, and so an open chat has time to mark itself
//     read before the count is taken.
// A failed fetch keeps the last value: a badge isn't worth an error.

const INSERT_DEBOUNCE_MS = 1000;

// Same per-mount topic suffix as ChatThreadScreen: a remount mustn't be handed
// the previous mount's channel while it's still leaving.
let channelSeq = 0;

export function useUnreadTotal(userId: string | null, refreshKey: string): number {
  const [total, setTotal] = useState(0);
  // Only the newest request may set the total; an older one finishing late is dropped.
  const requestSeq = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    if (!userId) return;
    requestSeq.current += 1;
    const mine = requestSeq.current;
    const { data, error } = await supabase.from('conversation_summaries').select('unread_count');
    if (error || mine !== requestSeq.current) return;
    const rows = (data ?? []) as { unread_count: number | null }[];
    setTotal(rows.reduce((sum, row) => sum + (row.unread_count ?? 0), 0));
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh, refreshKey]);

  useEffect(() => {
    if (!userId) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void refresh();
      }, INSERT_DEBOUNCE_MS);
    };

    channelSeq += 1;
    const channel = supabase
      .channel(`unread:${userId}:${channelSeq}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, schedule)
      .subscribe();

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      if (timer) clearTimeout(timer);
      appStateSub.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  return userId ? total : 0;
}
