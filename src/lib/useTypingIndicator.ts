import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from './supabase';

// "X is typing" for one conversation (T21), over Realtime *broadcast*: an
// ephemeral message between the two open chats. Nothing is written to the DB.
//
// Why not the chat's existing channel: its topic carries a per-mount suffix
// (see ChatThreadScreen) and broadcast is routed by topic, so the two phones
// would never hear each other on it. This channel's topic is shared by both
// sides of the conversation instead.
//
// The same topic brings back the problem that suffix solves: realtime-js hands
// back an existing channel with a matching topic, and one still leaving (from
// the previous visit to this chat) can't be subscribed again. So a stale
// channel is removed first, and the new one opens once it's gone.
//
// Privacy: this is a public broadcast channel. Anyone signed in who knew the
// conversation's UUID could hear "someone is typing" in it, and nothing else:
// the payload is only the sender's id.

/** Send at most one "typing" event per this many ms while the user types. */
const SEND_EVERY_MS = 2000;
/** Hide the indicator this long after the last event from the other side. */
const HIDE_AFTER_MS = 4000;
const EVENT = 'typing';

interface TypingPayload {
  user_id?: string;
}

export interface TypingIndicator {
  /** The other side typed within the last few seconds. */
  otherTyping: boolean;
  /** Call on every keystroke with text in the box; it throttles itself. */
  notifyTyping: () => void;
  /** Hide the indicator now (their message just arrived). */
  clearOtherTyping: () => void;
}

export function useTypingIndicator(conversationId: string, myId: string | null): TypingIndicator {
  const [otherTyping, setOtherTyping] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSentRef = useRef(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearOtherTyping = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setOtherTyping(false);
  }, []);

  useEffect(() => {
    if (!myId) return undefined;
    const topic = `typing:${conversationId}`;
    let active = true;
    let channel: RealtimeChannel | null = null;

    const open = () => {
      channel = supabase
        .channel(topic, { config: { broadcast: { self: false, ack: false } } })
        .on('broadcast', { event: EVENT }, ({ payload }) => {
          const from = (payload as TypingPayload | undefined)?.user_id;
          if (!from || from === myId) return;
          setOtherTyping(true);
          if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          hideTimerRef.current = setTimeout(() => {
            hideTimerRef.current = null;
            setOtherTyping(false);
          }, HIDE_AFTER_MS);
        })
        .subscribe();
      channelRef.current = channel;
    };

    const stale = supabase.getChannels().find((c) => c.topic === `realtime:${topic}`);
    if (stale) {
      void supabase.removeChannel(stale).then(() => {
        if (active) open();
      });
    } else {
      open();
    }

    return () => {
      active = false;
      channelRef.current = null;
      lastSentRef.current = 0;
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setOtherTyping(false);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [conversationId, myId]);

  const notifyTyping = useCallback(() => {
    const channel = channelRef.current;
    // Only over the open socket: send() would otherwise fall back to a REST
    // call per keystroke burst, which a typing hint isn't worth.
    if (!channel || channel.state !== 'joined' || !myId) return;
    const now = Date.now();
    if (now - lastSentRef.current < SEND_EVERY_MS) return;
    lastSentRef.current = now;
    void channel.send({ type: 'broadcast', event: EVENT, payload: { user_id: myId } });
  }, [myId]);

  return { otherTyping, notifyTyping, clearOtherTyping };
}
