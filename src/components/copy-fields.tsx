"use client";

import { useEffect, useRef, useState } from "react";
import { CONDITIONS } from "@/db/schema";
import { applyTag, suggestTags } from "@/lib/tags";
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
  knownTags = [],
}: {
  errors?: FieldErrors;
  values?: Record<string, string>;
  idPrefix?: string;
  /** Tags already in use, most-used first, offered as one-click suggestions. */
  knownTags?: string[];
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
        <TagInput id={id("tags")} defaultValue={values.tags ?? ""} knownTags={knownTags} />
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

/**
 * The tags text input plus buttons for tags already in use, filtered by what is being typed.
 * Stays uncontrolled so React's reset after a successful submit clears it like the other fields;
 * `text` only mirrors it to pick the suggestions.
 */
function TagInput({ id, defaultValue, knownTags }: { id: string; defaultValue: string; knownTags: string[] }) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(defaultValue);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    // The reset event fires before the inputs change, so read the value on the next frame.
    const onReset = () => requestAnimationFrame(() => setText(ref.current?.value ?? ""));
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const suggestions = suggestTags(text, knownTags);

  function add(tag: string) {
    const input = ref.current;
    if (!input) return;
    input.value = applyTag(input.value, tag);
    setText(input.value);
    input.focus();
  }

  return (
    <>
      <input
        ref={ref}
        id={id}
        name="tags"
        placeholder="giallo, rewatch"
        defaultValue={defaultValue}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        className="input"
      />
      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Your tags">
          {suggestions.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => add(t)}
              className="chip cursor-pointer hover:border-foreground/40 hover:text-foreground"
              aria-label={`Add tag ${t}`}
            >
              + {t}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
