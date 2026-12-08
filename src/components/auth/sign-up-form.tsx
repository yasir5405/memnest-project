"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { GoogleButton, OrDivider, PasswordInput } from "@/components/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import { MESSAGES } from "@/lib/messages";
import { signUpSchema, type SignUpInput } from "@/lib/validators";

export function SignUpForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const { error } = await authClient.signUp.email({ name: values.name, email: values.email, password: values.password });
    if (error) {
      const exists =
        error.code === "USER_ALREADY_EXISTS" ||
        error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
        error.status === 422 ||
        /already exists/i.test(error.message ?? "");
      if (exists) {
        form.setError("root", { message: MESSAGES.auth.emailTaken });
      } else if (error.code === "PASSWORD_TOO_SHORT") {
        form.setError("password", { message: "Use at least 8 characters." });
      } else {
        form.setError("root", { message: error.status === 429 ? MESSAGES.generic.rateLimited : (error.message ?? MESSAGES.generic.error) });
      }
      return;
    }
    toast.success(MESSAGES.auth.signedUp);
    router.replace("/app");
    router.refresh();
  });

  return (
    <div className="flex flex-col gap-6">
      {googleEnabled && (
        <>
          <GoogleButton callbackURL="/app" />
          <OrDivider />
        </>
      )}
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
              id="name"
              autoComplete="name"
              placeholder="Ayaan Rao"
              className="h-11 rounded-2xl"
              aria-invalid={Boolean(errors.name)}
              {...form.register("name")}
            />
            <FieldError errors={[errors.name]} />
          </Field>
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
              autoComplete="new-password"
              className="h-11 rounded-2xl"
              aria-invalid={Boolean(errors.password)}
              {...form.register("password")}
            />
            {errors.password ? <FieldError errors={[errors.password]} /> : <FieldDescription>At least 8 characters.</FieldDescription>}
          </Field>
          {errors.root && (
            <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {errors.root.message}
            </p>
          )}
          <Button type="submit" className="h-11 w-full rounded-2xl text-sm" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            Create your memory nest
          </Button>
        </FieldGroup>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have a nest?{" "}
        <Link href="/sign-in" className="font-medium text-foreground underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
