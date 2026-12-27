import * as React from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { FormField } from "@/components/FormField";
import { Button } from "@/components/ui/Button";
import { apiFetch, ApiError } from "@/lib/api";
import type { MessageResponse } from "@/types/api";

const schema = z.object({
  email: z.string().email("Please enter a valid email address."),
});

type Values = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<MessageResponse | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onBlur",
  });

  const onSubmit = async (values: Values) => {
    setServerError(null);
    try {
      const res = await apiFetch<MessageResponse>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setResult(res);
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.detail : "Could not send reset link.",
      );
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we'll send you a secure reset link."
    >
      {result ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
            <MailCheck className="h-6 w-6" />
          </div>
          <p className="text-sm text-ink">{result.message}</p>

          {result.dev_token && (
            <div className="rounded-md border border-border bg-surface-warm p-3 text-left text-xs text-ink-muted">
              <p className="font-medium text-ink">Development reset link:</p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(result.dev_token)}`}
                className="mt-1 inline-block break-all font-medium text-accent underline"
              >
                Open password reset page
              </Link>
            </div>
          )}

          <Link to="/login" className="block pt-2">
            <Button variant="secondary" className="w-full">
              Back to log in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-danger"
            >
              {serverError}
            </div>
          )}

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

          <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
            Send password reset link
          </Button>

          <p className="text-center text-sm text-ink-muted">
            Remembered your password?{" "}
            <Link to="/login" className="font-medium text-accent hover:underline">
              Back to log in
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
