"use client";

import { CONDITIONS } from "@/db/schema";
import type { FieldErrors } from "@/lib/validation";
import { Checkbox, Field } from "./form";

/**
 * Inputs for one physical copy. Shared by the add-release, add-copy and edit-copy forms.
 * `idPrefix` keeps input ids unique when several of these forms are on one page.
 */
export function CopyFields({
  errors,
  values = {},
  idPrefix = "",
}: {
  errors?: FieldErrors;
  values?: Record<string, string>;
  idPrefix?: string;
}) {
  const id = (name: string) => `${idPrefix}${name}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Acquired on" name="acquiredOn" id={id("acquiredOn")} errors={errors}>
        <input id={id("acquiredOn")} name="acquiredOn" type="date" defaultValue={values.acquiredOn} className="input" />
      </Field>
      <Field label="Price paid" name="pricePaid" id={id("pricePaid")} errors={errors}>
        <input
          id={id("pricePaid")}
          name="pricePaid"
          inputMode="decimal"
          placeholder="24.99"
          defaultValue={values.pricePaid}
          className="input"
        />
      </Field>
      <Field label="Store" name="store" id={id("store")} errors={errors}>
        <input
          id={id("store")}
          name="store"
          placeholder="e.g. B&N half-off sale"
          defaultValue={values.store}
          className="input"
        />
      </Field>
      <Field label="Condition" name="condition" id={id("condition")} errors={errors}>
        <select id={id("condition")} name="condition" className="input" defaultValue={values.condition ?? ""}>
          <option value="">—</option>
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Shelf location" name="location" id={id("location")} errors={errors}>
        <input
          id={id("location")}
          name="location"
          placeholder="Shelf 2, row 3"
          defaultValue={values.location}
          className="input"
        />
      </Field>
      <Field label="Tags (comma-separated)" name="tags" id={id("tags")} errors={errors} className="sm:col-span-2">
        <input id={id("tags")} name="tags" placeholder="giallo, rewatch" defaultValue={values.tags} className="input" />
      </Field>
      <div className="flex flex-col justify-end gap-2 pb-1">
        <Checkbox name="hasSlipcover" label="Has slipcover" defaultChecked={values.hasSlipcover === "on"} />
        <Checkbox name="isSealed" label="Still sealed" defaultChecked={values.isSealed === "on"} />
      </div>
      <Field label="Notes" name="notes" id={id("notes")} errors={errors} className="sm:col-span-2 lg:col-span-4">
        <textarea id={id("notes")} name="notes" rows={2} defaultValue={values.notes} className="input" />
      </Field>
    </div>
  );
}
