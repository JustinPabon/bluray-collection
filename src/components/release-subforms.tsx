"use client";

import { useActionState } from "react";
import { addCopy, addFeature } from "@/app/actions";
import { FEATURE_KINDS } from "@/db/schema";
import type { FormState } from "@/lib/validation";
import { CopyFields } from "./copy-fields";
import { Field, FormMessage, SubmitButton } from "./form";

export function AddCopyForm({ releaseId }: { releaseId: number }) {
  const [state, action] = useActionState<FormState, FormData>(addCopy.bind(null, releaseId), { errors: {} });
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="space-y-4">
      <CopyFields errors={state.errors} values={state.values} />
      <div className="flex items-center gap-4">
        <SubmitButton>Add copy</SubmitButton>
        <FormMessage message={state.message} />
      </div>
    </form>
  );
}

export function AddFeatureForm({ releaseId }: { releaseId: number }) {
  const [state, action] = useActionState<FormState, FormData>(addFeature.bind(null, releaseId), { errors: {} });
  const v = state.values ?? {};
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="grid gap-3 sm:grid-cols-[10rem_1fr_12rem_auto] sm:items-end">
      <Field label="Kind" name="kind" errors={state.errors}>
        <select id="kind" name="kind" defaultValue={v.kind ?? "commentary"} className="input">
          {FEATURE_KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </Field>
      <Field label="Description" name="description" errors={state.errors}>
        <input id="description" name="description" defaultValue={v.description} className="input" />
      </Field>
      <Field label="Contributor" name="contributor" errors={state.errors}>
        <input id="contributor" name="contributor" defaultValue={v.contributor} placeholder="optional" className="input" />
      </Field>
      <SubmitButton>Add</SubmitButton>
    </form>
  );
}
