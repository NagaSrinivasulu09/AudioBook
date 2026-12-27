import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { AuthLayout } from "@/components/AuthLayout";
import { FormField } from "@/components/FormField";
import { Button } from "@/components/ui/Button";
import { apiFetch, ApiError } from "@/lib/api";
import type { MessageResponse } from "@/types/api";

const signupSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name is too long."),
    email: z.string().email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer."),
    confirm_password: z.string().min(1, "Please confirm your password."),
    accept_terms: z.boolean().refine((v) => v === true, {
      message: "You must accept the Terms and Conditions.",
    }),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

type SignupValues = z.infer<typeof signupSchema>;

export function SignupPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    mode: "onBlur",
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      confirm_password: "",
      accept_terms: false,
    },
  });

  const onSubmit = async (values: SignupValues) => {
    setServerError(null);
    try {
      await apiFetch<MessageResponse>("/auth/signup", {
        method: "POST",
        body: JSON.stringify(values),
      });
      navigate("/login", {
        replace: true,
        state: { toast: "Account created! Please log in." },
      });
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.detail : "Unable to create account right now.",
      );
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Turn PDFs, papers, and books into natural audio."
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
          id="full_name"
          label="Full name"
          required
          placeholder="Ada Lovelace"
          autoComplete="name"
          error={errors.full_name?.message}
          disabled={isSubmitting}
          {...register("full_name")}
        />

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
          placeholder="At least 8 characters"
          hint="Use at least 8 characters. Passphrases are encouraged."
          autoComplete="new-password"
          error={errors.password?.message}
          disabled={isSubmitting}
          {...register("password")}
        />

        <FormField
          id="confirm_password"
          label="Confirm password"
          type="password"
          required
          allowPasswordToggle
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={errors.confirm_password?.message}
          disabled={isSubmitting}
          {...register("confirm_password")}
        />

        <div className="space-y-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-muted">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-border text-accent focus:ring-accent"
              disabled={isSubmitting}
              {...register("accept_terms")}
            />
            <span>
              I agree to the{" "}
              <span className="font-medium text-ink underline">Terms of Service</span>{" "}
              and{" "}
              <span className="font-medium text-ink underline">Privacy Policy</span>.
            </span>
          </label>
          {errors.accept_terms && (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.accept_terms.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
          Create account
        </Button>

        <p className="text-center text-sm text-ink-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
