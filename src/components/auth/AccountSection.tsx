import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogIn, LogOut, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth/useAuth";
import { withRequestDeadline } from "@/lib/requests";

interface AccountSectionProps {
  /** Called after a navigation action, so the drawer can close itself. */
  onNavigate?: () => void;
}

const signOutError = "Could not sign out. Check your connection and try again.";

export function AccountSection({ onNavigate }: AccountSectionProps) {
  const { isAuthenticated, isLoading, userEmail } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const navigate = useNavigate();

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      const { error } = await withRequestDeadline(supabase.auth.signOut(), { message: signOutError });
      if (error) {
        toast.error(signOutError);
        return;
      }
      toast.success("Signed out");
      onNavigate?.();
      navigate({ to: "/signin", replace: true });
    } catch {
      toast.error(signOutError);
    } finally {
      setIsSigningOut(false);
    }
  }

  if (isLoading) return null;

  return (
    <div className="border-t border-border p-3">
      {isAuthenticated ? (
        <div className="space-y-2">
          <p className="truncate px-3 text-xs text-muted-foreground">{userEmail}</p>
          <Button variant="outline" className="w-full justify-start gap-3" disabled={isSigningOut} onClick={() => void handleSignOut()}>
            <LogOut className="size-4" aria-hidden="true" />
            {isSigningOut ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <Button asChild variant="outline" className="w-full justify-start gap-3">
            <Link to="/signin" onClick={onNavigate}>
              <LogIn className="size-4" aria-hidden="true" />
              Sign in
            </Link>
          </Button>
          <Button asChild variant="ghost" className="w-full justify-start gap-3">
            <Link to="/signup" onClick={onNavigate}>
              <UserPlus className="size-4" aria-hidden="true" />
              Create account
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
