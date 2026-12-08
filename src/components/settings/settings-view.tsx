"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleOff, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { useCurrentUser } from "@/components/layout/user-context";
import { UserAvatar, useSignOut } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useStatus } from "@/hooks/use-search";
import { authClient } from "@/lib/auth-client";
import { MESSAGES } from "@/lib/messages";
import { apiFetch } from "@/lib/query-client";
import { deleteAccountSchema, profileSchema, type DeleteAccountInput, type ProfileInput } from "@/lib/validators";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-border/70 bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-2xl">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function ProfileForm() {
  const { user, setUser } = useCurrentUser();
  const router = useRouter();
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name } });
  const { errors, isSubmitting, isDirty } = form.formState;
  const draftName = useWatch({ control: form.control, name: "name" });

  const onSubmit = form.handleSubmit(async ({ name }) => {
    const { error } = await authClient.updateUser({ name });
    if (error) {
      form.setError("name", { message: error.message ?? MESSAGES.generic.error });
      return;
    }
    setUser({ ...user, name });
    form.reset({ name });
    toast.success(MESSAGES.account.profileUpdated);
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <UserAvatar name={draftName || user.name} className="size-12 text-base" />
        <div className="min-w-0">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <Field data-invalid={Boolean(errors.name)}>
        <FieldLabel htmlFor="profile-name">Name</FieldLabel>
        <Input id="profile-name" className="h-10 rounded-2xl" autoComplete="name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
        <FieldError errors={[errors.name]} />
      </Field>
      <Field>
        <FieldLabel htmlFor="profile-email">Email</FieldLabel>
        <Input id="profile-email" className="h-10 rounded-2xl" value={user.email} readOnly disabled />
        <FieldDescription>Your email can&apos;t be changed here.</FieldDescription>
      </Field>
      <Button type="submit" className="w-fit rounded-full px-5" disabled={isSubmitting || !isDirty}>
        {isSubmitting && <Spinner />}
        Save profile
      </Button>
    </form>
  );
}

function Appearance() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // next-themes only knows the theme on the client.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- standard next-themes mount guard
  useEffect(() => setMounted(true), []);
  return (
    <ToggleGroup
      type="single"
      value={mounted ? (theme ?? "system") : undefined}
      onValueChange={(value) => value && setTheme(value)}
      className="w-fit rounded-full bg-muted p-1"
      aria-label="Theme"
    >
      {[
        { value: "light", label: "Light", icon: Sun },
        { value: "dark", label: "Dark", icon: Moon },
        { value: "system", label: "System", icon: Monitor },
      ].map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem key={value} value={value} className="h-8 gap-1.5 rounded-full! px-4 data-[state=on]:bg-background data-[state=on]:shadow-xs">
          <Icon className="size-4" aria-hidden /> {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function AiStatus() {
  const { data, isPending, isError } = useStatus();
  if (isPending) return <Skeleton className="h-16 w-full rounded-2xl" />;
  if (isError) return <p className="text-sm text-destructive">{MESSAGES.generic.error}</p>;
  const rows = [
    {
      label: "AI features",
      on: data.ai,
      detail: data.ai ? "Semantic search, Ask, auto-titles and tag suggestions are on." : "Add GEMINI_API_KEY to turn on semantic search, Ask, titles and tags.",
    },
    {
      label: "Vector search",
      on: true,
      detail: data.vectorBackend === "atlas" ? "MongoDB Atlas Vector Search" : "Built-in (computed in the app, fine for personal nests)",
    },
    { label: "Google sign-in", on: data.google, detail: data.google ? "Configured" : "Not configured" },
  ];
  return (
    <ul className="flex flex-col divide-y divide-border/70">
      {rows.map((row) => (
        <li key={row.label} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          {row.on ? <CircleCheck className="mt-0.5 size-4 text-primary" aria-label="On" /> : <CircleOff className="mt-0.5 size-4 text-muted-foreground" aria-label="Off" />}
          <div>
            <p className="text-sm font-medium">{row.label}</p>
            <p className="text-sm text-muted-foreground">{row.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const form = useForm<DeleteAccountInput>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { confirm: "" as unknown as "DELETE" },
  });
  const { errors, isSubmitting } = form.formState;
  const typed = useWatch({ control: form.control, name: "confirm" }) === "DELETE";

  const onSubmit = form.handleSubmit(async () => {
    try {
      const { message } = await apiFetch<{ deleted: boolean }>("/api/account", { method: "DELETE" });
      qc.clear();
      toast.success(message);
      window.location.replace(new URL("/", window.location.origin));
    } catch (error) {
      form.setError("root", { message: error instanceof Error ? error.message : MESSAGES.generic.error });
    }
  });

  return (
    <>
      <Button variant="destructive" className="w-fit rounded-full" onClick={() => setOpen(true)}>
        Delete my nest
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (isSubmitting) return;
          setOpen(next);
          if (!next) form.reset();
        }}
      >
        <DialogContent>
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal">Delete your whole nest?</DialogTitle>
              <DialogDescription>
                Every note, link, tag and your account will be permanently deleted. This can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <Field data-invalid={Boolean(errors.confirm)}>
              <FieldLabel htmlFor="confirm-delete">
                Type <span className="font-mono font-semibold">DELETE</span> to confirm
              </FieldLabel>
              <Input id="confirm-delete" autoComplete="off" className="h-10 rounded-2xl" aria-invalid={Boolean(errors.confirm)} {...form.register("confirm")} />
              <FieldError errors={[errors.confirm]} />
            </Field>
            {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>
                Keep my nest
              </Button>
              <Button type="submit" className="bg-destructive text-white hover:bg-destructive/90" disabled={!typed || isSubmitting}>
                {isSubmitting && <Spinner />}
                Delete everything
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SettingsView() {
  const { signOut, pending } = useSignOut();
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
      <h1 className="font-serif text-4xl sm:text-5xl">Settings</h1>
      <Section title="Profile">
        <ProfileForm />
      </Section>
      <Section title="Appearance" description="Paper by day, ink by night, or follow your system.">
        <Appearance />
      </Section>
      <Section title="AI & search" description="What's switched on for this Memnest server.">
        <AiStatus />
      </Section>
      <Section title="Session">
        <Button variant="outline" className="w-fit rounded-full" onClick={() => void signOut()} disabled={pending}>
          {pending ? <Spinner /> : <LogOut />}
          Sign out
        </Button>
      </Section>
      <section className="flex flex-col gap-4 rounded-3xl border border-destructive/40 p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-serif text-2xl text-destructive">Danger zone</h2>
          <p className="text-sm text-muted-foreground">Delete every save, tag and your account.</p>
        </div>
        <DeleteAccount />
      </section>
    </div>
  );
}
