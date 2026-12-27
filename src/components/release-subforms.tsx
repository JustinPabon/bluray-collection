"use client";

import { useActionState, useState } from "react";
import { addCopy, addFeature, updateCopy } from "@/app/actions";
import { FEATURE_KINDS } from "@/db/schema";
import type { ReleaseDetail } from "@/lib/queries";
import type { FormState } from "@/lib/validation";
import { CopyFields } from "./copy-fields";
import { Field, FormMessage, SubmitButton } from "./form";

export function AddCopyForm({ releaseId, knownTags }: { releaseId: number; knownTags: string[] }) {
  const [state, action] = useActionState<FormState, FormData>(addCopy.bind(null, releaseId), { errors: {} });
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="space-y-4">
      <CopyFields errors={state.errors} values={state.values} knownTags={knownTags} />
      <div className="flex items-center gap-4">
        <SubmitButton>Add copy</SubmitButton>
        <FormMessage message={state.message} />
      </div>
    </form>
  );
}

type Copy = ReleaseDetail["copies"][number];

/** The copy as form values, in the same shape the form submits. */
function copyFormValues(c: Copy): Record<string, string> {
  return {
    acquiredOn: c.acquiredOn ?? "",
    pricePaid: c.pricePaid != null ? c.pricePaid.toFixed(2) : "",
    store: c.store ?? "",
    condition: c.condition ?? "",
    location: c.location ?? "",
    tags: c.tags.join(", "),
    hasSlipcover: c.hasSlipcover ? "on" : "",
    isSealed: c.isSealed ? "on" : "",
    notes: c.notes ?? "",
  };
}

/** "Edit" toggle for one copy; opens its fields in place and closes after a successful save. */
export function EditCopyForm({ copy, releaseId, knownTags }: { copy: Copy; releaseId: number; knownTags: string[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await updateCopy(copy.id, releaseId, prev, formData);
    if (!result.values) setOpen(false); // values are echoed back only when the save failed
    return result;
  }, { errors: {} });

  if (!open) {
    return (
      <button type="button" className="btn text-xs" onClick={() => setOpen(true)} aria-label="Edit this copy">
        Edit
      </button>
    );
  }

  return (
    <form
      action={action}
      key={JSON.stringify(state.values ?? null)}
      className="order-last basis-full space-y-4 border-t border-border pt-4"
    >
      <CopyFields errors={state.errors} values={state.values ?? copyFormValues(copy)} idPrefix={`copy-${copy.id}-`}
        knownTags={knownTags}
      />
      <div className="flex items-center gap-2">
        <SubmitButton>Save copy</SubmitButton>
        <button type="button" className="btn" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <FormMessage message={state.message} isError={!!state.values} />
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
