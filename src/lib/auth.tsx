import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { initSupabase, supabase, siteUrl } from "./supabase";
import type { DoerProfile, Profile } from "./shared/database.types";
import { IS_DOER } from "./env";
import { signupAgreementMetadata } from "./legal";

type AuthState = {
  ready: boolean;
  bootError: string | null;
  session: Session | null;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  doerProfile: DoerProfile | null;
  refreshProfile: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (fullName: string, email: string, password: string) => Promise<{ error: string | null; needsConfirm: boolean }>;
  resetPassword: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  retryBoot: () => void;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootTry, setBootTry] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [doerProfile, setDoerProfile] = useState<DoerProfile | null>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        setBootError(null);
        const sb = await initSupabase();
        const { data } = await sb.auth.getSession();
        setSession(data.session);
        const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
        unsub = () => sub.subscription.unsubscribe();
      } catch (e) {
        setBootError(e instanceof Error ? e.message : "Can't reach Done right now.");
      } finally {
        setReady(true);
      }
    })();
    return () => unsub?.();
  }, [bootTry]);

  const userId = session?.user.id ?? null;

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setDoerProfile(null);
      return;
    }
    const sb = supabase();
    const [{ data: p }, dp] = await Promise.all([
      sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
      IS_DOER
        ? sb.from("doer_profiles").select("*").eq("user_id", userId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    setProfile((p as Profile) ?? null);
    setDoerProfile((dp.data as DoerProfile) ?? null);
  }, [userId]);

  useEffect(() => {
    if (ready && !bootError) void refreshProfile();
  }, [ready, bootError, refreshProfile]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      bootError,
      session,
      userId,
      email: session?.user.email ?? null,
      profile,
      doerProfile,
      refreshProfile,
      retryBoot: () => {
        setReady(false);
        setBootTry((n) => n + 1);
      },
      async signIn(email, password) {
        const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
        return error ? friendlyAuthError(error.message) : null;
      },
      async signUp(fullName, email, password) {
        if (password.length < 8) return { error: "Password must be at least 8 characters.", needsConfirm: false };
        const { data, error } = await supabase().auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() || null, ...signupAgreementMetadata() }, emailRedirectTo: `${siteUrl}/auth/callback` },
        });
        if (error) return { error: friendlyAuthError(error.message), needsConfirm: false };
        return { error: null, needsConfirm: !data.session };
      },
      async resetPassword(email) {
        const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${siteUrl}/auth/callback`,
        });
        return error ? error.message : null;
      },
      async signOut() {
        await supabase().auth.signOut();
      },
    }),
    [ready, bootError, session, userId, profile, doerProfile, refreshProfile]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function friendlyAuthError(message: string): string {
  if (/invalid login/i.test(message)) return "That email and password don't match.";
  if (/email not confirmed/i.test(message)) return "Check your email and tap the link to confirm your account first.";
  return message;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
