import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2 } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { FormField } from "@/components/FormField";
import { Button } from "@/components/ui/Button";
import { apiFetch, ApiError } from "@/lib/api";
import type { MessageResponse } from "@/types/api";

const schema = z
  .object({
    new_password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer."),
    confirm_new_password: z.string().min(1, "Please confirm your new password."),
  })
  .refine((d) => d.new_password === d.confirm_new_password, {
    message: "Passwords do not match.",
    path: ["confirm_new_password"],
  });

type Values = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [doneMessage, setDoneMessage] = React.useState<string | null>(null);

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
      const res = await apiFetch<MessageResponse>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          token,
          new_password: values.new_password,
          confirm_new_password: values.confirm_new_password,
        }),
      });
      setDoneMessage(res.message);
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.detail : "Invalid or expired reset token.",
      );
    }
  };

  if (!token) {
    return (
      <AuthLayout
        title="Invalid reset link"
        subtitle="The password reset token is missing."
      >
        <div className="space-y-4 text-center">
          <p className="text-sm text-ink-muted">
            Please request a new password reset link.
          </p>
          <Link to="/forgot-password" className="block">
            <Button className="w-full">Request reset link</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (doneMessage) {
    return (
      <AuthLayout
        title="Password updated"
        subtitle="Your account is secured with your new password."
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-ink">{doneMessage}</p>
          <Link to="/login" className="block">
            <Button className="w-full">Log in</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter a strong password of at least 8 characters."
    >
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
          id="new_password"
          label="New password"
          type="password"
          required
          allowPasswordToggle
          placeholder="At least 8 characters"
          autoComplete="new-password"
          error={errors.new_password?.message}
          disabled={isSubmitting}
          {...register("new_password")}
        />

        <FormField
          id="confirm_new_password"
          label="Confirm new password"
          type="password"
          required
          allowPasswordToggle
          placeholder="Re-enter your new password"
          autoComplete="new-password"
          error={errors.confirm_new_password?.message}
          disabled={isSubmitting}
          {...register("confirm_new_password")}
        />

        <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
