import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/errors";
import { withRequestDeadline } from "@/lib/requests";

export interface AuthSnapshot { session: Session | null; isLoading: boolean; error: string | null; revision: number }
export const serverAuthSnapshot: AuthSnapshot = { session: null, isLoading: true, error: null, revision: 0 };
let snapshot = serverAuthSnapshot;
const listeners = new Set<() => void>();
let unsubscribe: (() => void) | null = null;
let generation = 0;

function publish(session: Session | null, error: string | null = null) {
  const identityChanged = session?.user.id !== snapshot.session?.user.id;
  snapshot = { session, isLoading: false, error, revision: snapshot.revision + (identityChanged ? 1 : 0) };
  listeners.forEach((listener) => listener());
}
export function getAuthSnapshot(): AuthSnapshot { return snapshot; }
export function subscribeAuth(listener: () => void): () => void {
  listeners.add(listener);
  if (!unsubscribe) {
    const currentGeneration = ++generation;
    let eventReceived = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (generation !== currentGeneration) return;
      eventReceived = true;
      publish(session);
    });
    unsubscribe = () => data.subscription.unsubscribe();
    const sessionError = "Your account session could not be loaded. Try signing in again; your device data is unchanged.";
    void withRequestDeadline(supabase.auth.getSession(), { message: sessionError }).then(({ data: sessionData, error }) => {
      if (generation !== currentGeneration || eventReceived) return;
      publish(error ? null : sessionData.session, error ? sessionError : null);
    }).catch((error: unknown) => {
      if (generation === currentGeneration && !eventReceived) publish(null, getErrorMessage(error, sessionError));
    });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && unsubscribe) { unsubscribe(); unsubscribe = null; generation += 1; }
  };
}