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
import { friendlyError } from '../lib/errors';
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
  /** a profile fetch after sign-in is still in flight */
  profileLoading: boolean;
  /** set when the profile couldn't be loaded (network/server), as opposed to "no row yet" */
  profileError: string | null;
  /** re-runs the profile fetch for the signed-in user */
  retryProfile: () => Promise<void>;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  /** returns an error message, or null on success */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<string | null>;
  /** inserts the profiles row for the signed-in user and updates state */
  createProfile: (role: Role, fullName: string) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface ProfileResult {
  /** null with no error means the user genuinely has no profile row yet */
  profile: Profile | null;
  error: unknown;
}

async function fetchProfile(userId: string): Promise<ProfileResult> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    // A failed request must not look like "no profile": that would send the
    // user to RoleSelection, where the insert then fails on the existing row.
    if (error) return { profile: null, error };
    return { profile: (data as Profile | null) ?? null, error: null };
  } catch (err: unknown) {
    return { profile: null, error: err };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // On failure the last loaded profile is kept, so a flaky refetch never
  // kicks an already signed-in user out to the retry screen.
  const applyProfileResult = useCallback((result: ProfileResult) => {
    if (result.error) {
      setProfileError(friendlyError(result.error));
      return;
    }
    setProfile(result.profile);
    setProfileError(null);
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session) {
        const result = await fetchProfile(data.session.user.id);
        if (active) applyProfileResult(result);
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
        setProfileError(null);
        return;
      }
      // Set now, not in the deferred fetch, so the gate never renders
      // RoleSelection for a user whose profile simply hasn't arrived yet.
      setProfileLoading(true);
      // Deferred: querying inside the auth callback can deadlock supabase-js's
      // internal auth lock, so fetch the profile on the next tick.
      setTimeout(async () => {
        const result = await fetchProfile(newSession.user.id);
        if (!active) return;
        applyProfileResult(result);
        setProfileLoading(false);
      }, 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [applyProfileResult]);

  const userId = session?.user.id ?? null;

  const retryProfile = useCallback(async (): Promise<void> => {
    if (!userId) return;
    applyProfileResult(await fetchProfile(userId));
  }, [applyProfileResult, userId]);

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
    return error ? friendlyError(error) : null;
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
      value={{
        session,
        profile,
        initializing,
        profileLoading,
        profileError,
        retryProfile,
        signUp,
        signIn,
        signOut,
        createProfile,
      }}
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
