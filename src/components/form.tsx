"use client";

import { useFormStatus } from "react-dom";
import type { FieldErrors } from "@/lib/validation";

export function Field({
  label,
  name,
  errors,
  className,
  children,
}: {
  label: string;
  name: string;
  errors?: FieldErrors;
  className?: string;
  children: React.ReactNode;
}) {
  const error = errors?.[name];
  return (
    <div className={className}>
      <label htmlFor={name} className="field-label">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Checkbox({
  name,
  label,
  defaultChecked,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-accent" />
      {label}
    </label>
  );
}

export function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

export function FormMessage({ message, isError }: { message?: string; isError?: boolean }) {
  if (!message) return null;
  return (
    <p role="status" className={`text-sm ${isError ? "text-danger" : "text-muted"}`}>
      {message}
    </p>
  );
}

/** A small form that runs a server action after a confirm() prompt. */
export function ConfirmButton({
  action,
  confirmText,
  children,
}: {
  action: () => Promise<void>;
  confirmText: string;
  children: React.ReactNode;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(confirmText)) e.preventDefault();
      }}
    >
      <button type="submit" className="btn btn-danger text-xs">
        {children}
      </button>
    </form>
  );
}
