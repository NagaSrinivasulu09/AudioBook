import * as React from "react";
import { Link } from "react-router-dom";
import { Headphones } from "lucide-react";
import { Card } from "@/components/ui/Card";

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-canvas px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground shadow-soft">
              <Headphones className="h-5 w-5" />
            </div>
            <span className="font-serif text-2xl font-semibold tracking-tight text-ink">
              PDF2Audio
            </span>
          </Link>
          <h1 className="mt-6 font-serif text-2xl font-semibold tracking-tight text-ink">
            {title}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">{subtitle}</p>
        </div>

        <Card className="p-6 sm:p-8">{children}</Card>
      </div>
    </div>
  );
}
