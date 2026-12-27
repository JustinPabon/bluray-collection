"use client";

import Link from "next/link";
import { useActionState, useLayoutEffect, useRef, useState } from "react";
import { saveRelease } from "@/app/actions";
import { EDITION_TYPES, FORMATS, REGIONS, type Release } from "@/db/schema";
import type { LabelWithLines } from "@/lib/queries";
import { filmInputSchema, type FilmInput, type FormState } from "@/lib/validation";
import { CopyFields } from "./copy-fields";
import { FilmPicker } from "./film-picker";
import { Checkbox, Field, FormMessage, SubmitButton } from "./form";

type Props = {
  labels: LabelWithLines[];
  /** Present when editing an existing release. */
  release?: Release;
  films?: FilmInput[];
  /** Defaults for a new release, e.g. guessed from a scanned barcode. */
  prefill?: ReleasePrefill;
  /** Tags already in use, offered as suggestions in the copy fields. */
  knownTags?: string[];
};

export type ReleasePrefill = {
  upc?: string;
  title?: string;
  year?: number | null;
  lineId?: number;
  spineNumber?: number;
  format?: string;
  editionType?: string;
};

function filmsFromValues(json: string | undefined): FilmInput[] | null {
  if (!json) return null;
  try {
    const parsed = filmInputSchema.array().safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Next keeps recently visited pages mounted but hidden (Cache Components preserves UI state with React's
 * <Activity>), so without this a saved or cancelled form would come back with its old values, including a title
 * prefilled from an earlier scan. The form gets a fresh instance:
 * - when the page is hidden after a save went through or Cancel was clicked; and
 * - whenever the prefill changes (e.g. /releases/new?upc=… then plain /releases/new), which only changes searchParams.
 * A draft you merely navigate away from mid-way is still kept.
 */
export function ReleaseForm(props: Props) {
  const [generation, setGeneration] = useState(0);
  const resetOnHide = useRef(false);

  useLayoutEffect(
    () => () => {
      if (resetOnHide.current) {
        resetOnHide.current = false;
        setGeneration((g) => g + 1);
      }
    },
    [],
  );

  return (
    <ReleaseFormInner
      key={`${generation}:${JSON.stringify(props.prefill ?? null)}`}
      {...props}
      setResetOnHide={(on) => {
        resetOnHide.current = on;
      }}
    />
  );
}

function ReleaseFormInner({
  labels,
  release,
  films = [],
  prefill,
  knownTags,
  setResetOnHide,
}: Props & { setResetOnHide: (on: boolean) => void }) {
  // Field defaults: the release being edited, else the prefill.
  const defaults: Partial<Release> = release ?? {
    upc: prefill?.upc,
    title: prefill?.title,
    lineId: prefill?.lineId,
    spineNumber: prefill?.spineNumber,
    format: FORMATS.find((f) => f === prefill?.format),
    editionType: EDITION_TYPES.find((e) => e === prefill?.editionType),
  };
  const [state, formAction] = useActionState<FormState, FormData>(async (prev, formData) => {
    // A successful save redirects (the await throws), leaving the flag set; a failed one returns errors to fix.
    setResetOnHide(true);
    const result = await saveRelease(prev, formData);
    setResetOnHide(false);
    return result;
  }, { errors: {} });
  const editing = Boolean(release);
  const errors = state.errors;

  // After a failed submit, prefer what the user typed over the original values.
  const v = (name: string, fallback: unknown) => state.values?.[name] ?? (fallback == null ? "" : String(fallback));
  const checked = (name: string, fallback: boolean) => (state.values ? state.values[name] === "on" : fallback);

  const [own, setOwn] = useState(!editing);
  const spineLineIds = new Set(labels.flatMap((l) => l.lines.filter((ln) => ln.hasSpineNumbers).map((ln) => ln.id)));
  const [lineId, setLineId] = useState(v("lineId", defaults.lineId));

  return (
    // key: remount after each failed submit so defaultValues pick up the echoed values
    <form action={formAction} key={JSON.stringify(state.values ?? null)} className="space-y-8">
      {release && <input type="hidden" name="id" value={release.id} />}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Films</h2>
        <FilmPicker
          initial={filmsFromValues(state.values?.films) ?? films}
          error={errors.films}
          suggestion={prefill?.title ? { title: prefill.title, year: prefill.year ?? null } : undefined}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Release</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Label / line" name="lineId" errors={errors} className="sm:col-span-2">
            <select
              id="lineId"
              name="lineId"
              className="input"
              value={lineId}
              onChange={(e) => setLineId(e.target.value)}
            >
              <option value="">Choose…</option>
              {labels.map(({ label, lines }) =>
                lines.length ? (
                  <optgroup key={label.id} label={label.name}>
                    {lines.map((ln) => (
                      <option key={ln.id} value={ln.id}>
                        {ln.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null,
              )}
            </select>
          </Field>
          <Field label="Spine #" name="spineNumber" errors={errors}>
            <input
              id="spineNumber"
              name="spineNumber"
              inputMode="numeric"
              defaultValue={v("spineNumber", defaults.spineNumber)}
              placeholder={spineLineIds.has(Number(lineId)) ? "e.g. 1043" : "n/a for this line"}
              className="input"
            />
          </Field>
          <Field label="Release date" name="releaseDate" errors={errors}>
            <input
              id="releaseDate"
              name="releaseDate"
              type="date"
              defaultValue={v("releaseDate", defaults.releaseDate)}
              className="input"
            />
          </Field>
          <Field label="Release title" name="title" errors={errors} className="sm:col-span-2">
            <input
              id="title"
              name="title"
              defaultValue={v("title", defaults.title)}
              placeholder="Usually the film title, or the box set name"
              className="input"
            />
          </Field>
          <Field label="Format" name="format" errors={errors}>
            <select id="format" name="format" defaultValue={v("format", defaults.format ?? "BD")} className="input">
              {FORMATS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </Field>
          <Field label="Region" name="region" errors={errors}>
            <select id="region" name="region" defaultValue={v("region", defaults.region)} className="input">
              <option value="">—</option>
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r === "free" ? "Region free" : `Region ${r}`}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Edition" name="editionType" errors={errors}>
            <select
              id="editionType"
              name="editionType"
              defaultValue={v("editionType", defaults.editionType ?? "standard")}
              className="input"
            >
              {EDITION_TYPES.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </Field>
          <Field label="Limited to (qty)" name="limitedQty" errors={errors}>
            <input
              id="limitedQty"
              name="limitedQty"
              inputMode="numeric"
              defaultValue={v("limitedQty", defaults.limitedQty)}
              placeholder="e.g. 3000"
              className="input"
            />
          </Field>
          <Field label="UPC / EAN" name="upc" errors={errors}>
            <input id="upc" name="upc" inputMode="numeric" defaultValue={v("upc", defaults.upc)} className="input" />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox name="isOop" label="Out of print" defaultChecked={checked("isOop", defaults.isOop ?? false)} />
          </div>
          <Field label="Transfer notes" name="transferNotes" errors={errors} className="sm:col-span-2 lg:col-span-4">
            <textarea
              id="transferNotes"
              name="transferNotes"
              rows={2}
              defaultValue={v("transferNotes", defaults.transferNotes)}
              placeholder="e.g. New 4K restoration from the original camera negative"
              className="input"
            />
          </Field>
        </div>
      </section>

      {!editing && (
        <section className="space-y-4">
          <label className="flex items-center gap-2 text-lg font-semibold">
            <input
              type="checkbox"
              name="own"
              checked={own}
              onChange={(e) => setOwn(e.target.checked)}
              className="size-4 accent-accent"
            />
            I own a copy
          </label>
          {own && <CopyFields errors={errors} values={state.values} knownTags={knownTags} />}
        </section>
      )}

      <div className="flex items-center gap-4">
        <SubmitButton>{editing ? "Save changes" : "Add release"}</SubmitButton>
        {/* Cancel discards whatever was typed; nothing is saved until submit. */}
        <Link href={release ? `/releases/${release.id}` : "/"} className="btn" onClick={() => setResetOnHide(true)}>
          Cancel
        </Link>
        <FormMessage message={state.message} isError />
        {Object.keys(errors).length > 0 && <FormMessage message="Fix the highlighted fields." isError />}
      </div>
    </form>
  );
}
