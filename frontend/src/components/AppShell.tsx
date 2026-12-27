import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Headphones, Library, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/library" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground shadow-soft">
                <Headphones className="h-5 w-5" />
              </div>
              <span className="font-serif text-xl font-semibold tracking-tight">
                PDF2Audio
              </span>
            </Link>

            <nav className="hidden items-center gap-1 sm:flex">
              <Link
                to="/library"
                className="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-warm"
              >
                <Library className="h-4 w-4 text-accent" />
                Library
              </Link>
            </nav>
          </div>

          {user && (
            <div className="flex items-center gap-3">
              {!user.is_verified && (
                <Link to="/verify-email">
                  <Badge tone="warning" className="hidden sm:inline-flex">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verify email
                  </Badge>
                </Link>
              )}
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium leading-none">{user.full_name}</p>
                <p className="mt-1 text-xs text-ink-muted">{user.email}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                aria-label="Log out"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 pb-32 sm:px-6">{children}</main>
    </div>
  );
}
