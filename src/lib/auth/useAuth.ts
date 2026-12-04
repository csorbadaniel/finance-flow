/**
 * Auth binding for the Supabase session.
 *
 * Keeps a single source of truth for "is someone signed in" and exposes the
 * current user's email for UI affordances.
 */
import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { getAuthSnapshot, serverAuthSnapshot, subscribeAuth } from "./sessionStore";

export interface AuthState {
  session: Session | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  userEmail: string | null;
  userId: string | null;
  error: string | null;
}

export function useAuth(): AuthState {
  const { session, isLoading, error } = useSyncExternalStore(subscribeAuth, getAuthSnapshot, () => serverAuthSnapshot);

  return {
    session,
    isAuthenticated: session !== null,
    isLoading,
    userEmail: session?.user.email ?? null,
    userId: session?.user.id ?? null,
    error,
  };
}
