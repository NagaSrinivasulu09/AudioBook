import * as React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, X } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { FormField } from "@/components/FormField";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch, ApiError } from "@/lib/api";
import type { User } from "@/types/api";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
  remember_me: z.boolean().default(false),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refetchUser } = useAuth();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [toastMessage, setToastMessage] = React.useState<string | null>(
    () => (location.state as { toast?: string } | null)?.toast ?? null,
  );

  React.useEffect(() => {
    const state = location.state as { toast?: string } | null;
    if (!state?.toast) return;
    setToastMessage(state.toast);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  React.useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
    defaultValues: {
      email: "",
      password: "",
      remember_me: false,
    },
  });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      await apiFetch<User>("/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      await refetchUser();
      navigate("/library", { replace: true });
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.detail : "Unable to log in. Please try again.",
      );
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to continue listening to your library."
    >
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-4 z-50 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="ml-1 rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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

        <FormField
          id="password"
          label="Password"
          type="password"
          required
          allowPasswordToggle
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password?.message}
          disabled={isSubmitting}
          {...register("password")}
        />

        <div className="flex items-center justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-muted">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border text-accent focus:ring-accent"
              disabled={isSubmitting}
              {...register("remember_me")}
            />
            Remember me
          </label>

          <Link
            to="/forgot-password"
            className="text-sm font-medium text-accent hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
          Log in
        </Button>

        <p className="text-center text-sm text-ink-muted">
          New to PDF2Audio?{" "}
          <Link to="/signup" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
