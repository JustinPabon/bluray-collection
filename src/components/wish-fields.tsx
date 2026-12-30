"use client";

import { useId } from "react";
import type { FieldErrors } from "@/lib/validation";
import { DEFAULT_PRIORITY, PRIORITIES } from "@/lib/wishlist";
import { Field } from "./form";

/** Priority, target price and notes. Shared by the wishlist forms and the add-release form. */
export function WishFields({ errors, values = {} }: { errors: FieldErrors; values?: Record<string, string> }) {
  const id = useId(); // pages stay mounted while hidden, so fixed ids could clash across routes
  return (
    <div className="grid gap-4 sm:grid-cols-[10rem_10rem_1fr]">
      <Field label="Priority" name="priority" id={`${id}priority`} errors={errors}>
        <select
          id={`${id}priority`}
          name="priority"
          defaultValue={values.priority ?? String(DEFAULT_PRIORITY)}
          className="input"
        >
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.text}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Target price" name="targetPrice" id={`${id}targetPrice`} errors={errors}>
        <input
          id={`${id}targetPrice`}
          name="targetPrice"
          inputMode="decimal"
          placeholder="19.99"
          defaultValue={values.targetPrice}
          className="input"
        />
      </Field>
      <Field label="Notes" name="notes" id={`${id}notes`} errors={errors}>
        <input
          id={`${id}notes`}
          name="notes"
          placeholder="e.g. wait for the half-off sale"
          defaultValue={values.notes}
          className="input"
        />
      </Field>
    </div>
  );
}
