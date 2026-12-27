import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { FormField } from "@/components/FormField";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch, ApiError } from "@/lib/api";
import type { MessageResponse } from "@/types/api";

const resendSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
});

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const { user, refetchUser } = useAuth();
  const [status, setStatus] = React.useState<
    "idle" | "verifying" | "verified" | "error"
  >(token ? "verifying" : "idle");
  const [message, setMessage] = React.useState<string>("");
  const [resendInfo, setResendInfo] = React.useState<MessageResponse | null>(null);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<MessageResponse>("/auth/verify-email", {
          method: "POST",
          body: JSON.stringify({ token }),
        });
        if (!active) return;
        setStatus("verified");
        setMessage(res.message);
        await refetchUser();
      } catch (err) {
        if (!active) return;
        setStatus("error");
        setMessage(
          err instanceof ApiError ? err.detail : "Verification link is invalid or expired.",
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [token, refetchUser]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resendSchema>>({
    resolver: zodResolver(resendSchema),
    defaultValues: { email: user?.email || "" },
  });

  const onResend = async (values: z.infer<typeof resendSchema>) => {
    const res = await apiFetch<MessageResponse>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify(values),
    });
    setResendInfo(res);
  };

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Confirm your email address to keep your account secure."
    >
      {status === "verifying" && (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="text-sm text-ink-muted">Verifying your email…</p>
        </div>
      )}

      {status === "verified" && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-ink">{message}</p>
          <Link to={user ? "/library" : "/login"} className="block">
            <Button className="w-full">
              {user ? "Go to library" : "Continue to log in"}
            </Button>
          </Link>
        </div>
      )}

      {(status === "error" || status === "idle") && (
        <div className="space-y-5">
          {status === "error" && (
            <div className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {resendInfo ? (
            <div className="space-y-3 text-center">
              <p className="text-sm text-ink">{resendInfo.message}</p>
              {resendInfo.dev_token && (
                <Link
                  to={`/verify-email?token=${encodeURIComponent(resendInfo.dev_token)}`}
                  className="inline-block text-xs font-medium text-accent underline"
                >
                  Open dev verification link
                </Link>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit(onResend)} noValidate className="space-y-4">
              <FormField
                id="email"
                label="Email address"
                type="email"
                required
                placeholder="you@example.com"
                autoComplete="email"
                error={errors.email?.message}
                disabled={isSubmitting}
                {...register("email")}
              />
              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                Resend verification email
              </Button>
            </form>
          )}

          <p className="text-center text-sm text-ink-muted">
            <Link to="/login" className="font-medium text-accent hover:underline">
              Back to log in
            </Link>
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
