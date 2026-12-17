"use client";

import { useActionState } from "react";
import { createLabel, createLine } from "@/app/actions";
import type { FormState } from "@/lib/validation";
import { Checkbox, Field, FormMessage, SubmitButton } from "./form";

export function AddLabelForm() {
  const [state, action] = useActionState<FormState, FormData>(createLabel, { errors: {} });
  const v = state.values ?? {};
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="card space-y-3 p-4">
      <h2 className="font-semibold">New label</h2>
      <Field label="Name" name="name" errors={state.errors}>
        <input id="name" name="name" defaultValue={v.name} className="input" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Country" name="country" errors={state.errors}>
          <input id="country" name="country" defaultValue={v.country} className="input" />
        </Field>
        <Field label="Website" name="website" errors={state.errors}>
          <input id="website" name="website" defaultValue={v.website} placeholder="https://…" className="input" />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Add label</SubmitButton>
        <FormMessage message={state.message} />
      </div>
    </form>
  );
}

export function AddLineForm({ labels }: { labels: { id: number; name: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(createLine, { errors: {} });
  const v = state.values ?? {};
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="card space-y-3 p-4">
      <h2 className="font-semibold">New line</h2>
      <Field label="Label" name="labelId" errors={state.errors}>
        <select id="labelId" name="labelId" defaultValue={v.labelId ?? ""} className="input">
          <option value="">Choose…</option>
          {labels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Line name" name="lineName" errors={{ lineName: state.errors.name }}>
        <input id="lineName" name="name" defaultValue={v.name} className="input" />
      </Field>
      <Checkbox name="hasSpineNumbers" label="Releases have spine numbers" defaultChecked={v.hasSpineNumbers === "on"} />
      <div className="flex items-center gap-3">
        <SubmitButton>Add line</SubmitButton>
        <FormMessage message={state.message} />
      </div>
    </form>
  );
}
