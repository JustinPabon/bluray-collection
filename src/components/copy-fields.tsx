"use client";

import { CONDITIONS } from "@/db/schema";
import type { FieldErrors } from "@/lib/validation";
import { Checkbox, Field } from "./form";

/** Inputs for one physical copy. Shared by the add-release form and the add-copy form. */
export function CopyFields({
  errors,
  values = {},
}: {
  errors?: FieldErrors;
  values?: Record<string, string>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Acquired on" name="acquiredOn" errors={errors}>
        <input id="acquiredOn" name="acquiredOn" type="date" defaultValue={values.acquiredOn} className="input" />
      </Field>
      <Field label="Price paid" name="pricePaid" errors={errors}>
        <input
          id="pricePaid"
          name="pricePaid"
          inputMode="decimal"
          placeholder="24.99"
          defaultValue={values.pricePaid}
          className="input"
        />
      </Field>
      <Field label="Store" name="store" errors={errors}>
        <input id="store" name="store" placeholder="e.g. B&N half-off sale" defaultValue={values.store} className="input" />
      </Field>
      <Field label="Condition" name="condition" errors={errors}>
        <select id="condition" name="condition" className="input" defaultValue={values.condition ?? ""}>
          <option value="">—</option>
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Shelf location" name="location" errors={errors}>
        <input id="location" name="location" placeholder="Shelf 2, row 3" defaultValue={values.location} className="input" />
      </Field>
      <Field label="Tags (comma-separated)" name="tags" errors={errors} className="sm:col-span-2">
        <input id="tags" name="tags" placeholder="giallo, rewatch" defaultValue={values.tags} className="input" />
      </Field>
      <div className="flex flex-col justify-end gap-2 pb-1">
        <Checkbox name="hasSlipcover" label="Has slipcover" defaultChecked={values.hasSlipcover === "on"} />
        <Checkbox name="isSealed" label="Still sealed" defaultChecked={values.isSealed === "on"} />
      </div>
      <Field label="Notes" name="notes" errors={errors} className="sm:col-span-2 lg:col-span-4">
        <textarea id="notes" name="notes" rows={2} defaultValue={values.notes} className="input" />
      </Field>
    </div>
  );
}
