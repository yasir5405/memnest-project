"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { GoogleButton, OrDivider, PasswordInput, safeNext } from "@/components/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import { DEMO_ACCOUNT } from "@/lib/constants";
import { MESSAGES } from "@/lib/messages";
import { signInSchema, type SignInInput } from "@/lib/validators";

export function SignInForm({
  googleEnabled,
  showDemo,
  next,
  expired,
}: {
  googleEnabled: boolean;
  showDemo: boolean;
  next?: string;
  expired?: boolean;
}) {
  const router = useRouter();
  const destination = safeNext(next);
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const { error } = await authClient.signIn.email({ email: values.email, password: values.password });
    if (error) {
      const message =
        error.status === 401 || error.code === "INVALID_EMAIL_OR_PASSWORD"
          ? MESSAGES.auth.invalidCredentials
          : error.status === 429
            ? MESSAGES.generic.rateLimited
            : (error.message ?? MESSAGES.generic.error);
      form.setError("root", { message });
      return;
    }
    toast.success(MESSAGES.auth.signedIn);
    router.replace(destination);
    router.refresh();
  });

  return (
    <div className="flex flex-col gap-6">
      {expired && !errors.root && (
        <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-sm text-secondary-foreground">{MESSAGES.auth.sessionExpired}</p>
      )}
      {googleEnabled && (
        <>
          <GoogleButton callbackURL={destination} />
          <OrDivider />
        </>
      )}
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-11 rounded-2xl"
              aria-invalid={Boolean(errors.email)}
              {...form.register("email")}
            />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field data-invalid={Boolean(errors.password)}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              className="h-11 rounded-2xl"
              aria-invalid={Boolean(errors.password)}
              {...form.register("password")}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          {errors.root && (
            <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {errors.root.message}
            </p>
          )}
          <Button type="submit" className="h-11 w-full rounded-2xl text-sm" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            Log in
          </Button>
          {showDemo && (
            <Button
              type="button"
              variant="ghost"
              className="h-10 w-full rounded-2xl text-sm text-muted-foreground"
              onClick={() => {
                form.setValue("email", DEMO_ACCOUNT.email, { shouldValidate: true });
                form.setValue("password", DEMO_ACCOUNT.password, { shouldValidate: true });
              }}
            >
              Try the demo account
            </Button>
          )}
        </FieldGroup>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-foreground underline-offset-4 hover:underline">
          Make a nest
        </Link>
      </p>
    </div>
  );
}
