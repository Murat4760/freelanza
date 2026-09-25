import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { t } from '../i18n';
import { supabase } from '../lib/supabase';
import type { Profile, Role } from '../types/models';

export interface SignUpResult {
  error: string | null;
  /** true when email confirmation is enabled in Supabase and no session was created */
  needsEmailConfirm: boolean;
}

export interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  /** restoring persisted session + first profile fetch */
  initializing: boolean;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  /** returns an error message, or null on success */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<string | null>;
  /** inserts the profiles row for the signed-in user and updates state */
  createProfile: (role: Role, fullName: string) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    // Treated as "no profile yet": the RoleSelection gate is the safe fallback.
    return null;
  }
  return (data as Profile | null) ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session) {
        const p = await fetchProfile(data.session.user.id);
        if (active) setProfile(p);
      }
      if (active) setInitializing(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'TOKEN_REFRESHED') {
        setSession(newSession);
        return;
      }
      setSession(newSession);
      if (!newSession) {
        setProfile(null);
        return;
      }
      // Deferred: querying inside the auth callback can deadlock supabase-js's
      // internal auth lock, so fetch the profile on the next tick.
      setTimeout(async () => {
        const p = await fetchProfile(newSession.user.id);
        if (active) setProfile(p);
      }, 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<SignUpResult> => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message, needsEmailConfirm: false };
    return { error: null, needsEmailConfirm: !data.session };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<string | null> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async (): Promise<string | null> => {
    const { error } = await supabase.auth.signOut();
    return error ? error.message : null;
  }, []);

  const createProfile = useCallback(
    async (role: Role, fullName: string): Promise<string | null> => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) return t('auth.notSignedIn');
      const { data, error } = await supabase
        .from('profiles')
        .insert({ id: userData.user.id, role, full_name: fullName })
        .select()
        .single();
      if (error) return error.message;
      setProfile(data as Profile);
      return null;
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{ session, profile, initializing, signUp, signIn, signOut, createProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
