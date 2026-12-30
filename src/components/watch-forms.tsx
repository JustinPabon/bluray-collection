"use client";

import { useActionState, useId, useState } from "react";
import { deleteWatch, logWatch, updateWatch } from "@/app/actions";
import { todayLocal } from "@/lib/dates";
import type { WatchableFilm, WatchItem } from "@/lib/queries";
import type { FormState } from "@/lib/validation";
import { RATINGS, starsText } from "@/lib/watches";
import { ConfirmButton, Field, FormMessage, SubmitButton } from "./form";

type Props = {
  /** What can be picked; with a single film there is no film select. */
  films: WatchableFilm[];
  /** Preselect a copy of this release. */
  releaseId?: number;
};

/** "Log a watch" button; opens the form in place and closes it after a successful save. */
export function LogWatch({ films, releaseId }: Props) {
  // Holds the date the form was opened on, so "today" comes from the browser's clock.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  if (!openedOn) {
    return (
      <button type="button" className="btn text-xs" onClick={() => setOpenedOn(todayLocal())}>
        Log a watch
      </button>
    );
  }
  return (
    <div className="basis-full">
      <WatchForm
        films={films}
        releaseId={releaseId}
        save={logWatch}
        initial={{ watchedOn: openedOn }}
        submitText="Save watch"
        onClose={() => setOpenedOn(null)}
      />
    </div>
  );
}

/** Edit and Remove for one logged watch. The film itself can't be changed. */
export function WatchActions({ watch, film }: { watch: WatchItem; film: WatchableFilm }) {
  const [open, setOpen] = useState(false);
  // If the release's films changed since, the copy it was watched from is no longer among the film's copies.
  const { copyId, release } = watch;
  const copies =
    copyId == null || film.copies.some((c) => c.id === copyId)
      ? film.copies
      : [...film.copies, { id: copyId, releaseId: release?.id ?? 0, text: release?.title ?? "The copy recorded" }];
  return (
    <>
      <div className="flex gap-2">
        <button type="button" className="btn text-xs" aria-expanded={open} onClick={() => setOpen(!open)}>
          Edit watch
        </button>
        <ConfirmButton action={deleteWatch.bind(null, watch.id)} confirmText="Remove this watch from the log?">
          Remove watch
        </ConfirmButton>
      </div>
      {open && (
        <div className="basis-full border-t border-border pt-4">
          <WatchForm
            films={[{ ...film, copies }]}
            save={updateWatch.bind(null, watch.id)}
            initial={{
              watchedOn: watch.watchedOn,
              rating: watch.rating != null ? String(watch.rating) : "",
              copyId: watch.copyId != null ? String(watch.copyId) : "",
              notes: watch.notes ?? "",
            }}
            submitText="Save changes"
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </>
  );
}

function WatchForm({
  films,
  releaseId,
  save,
  initial,
  submitText,
  onClose,
}: Props & {
  save: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial: Record<string, string>;
  submitText: string;
  onClose: () => void;
}) {
  const id = useId();
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await save(prev, formData);
    if (!result.values) onClose();
    return { ...result, attempt: (prev.attempt ?? 0) + 1 };
  }, { errors: {} });
  // Looked up in the current films each time: this form can stay open while the release's films are edited.
  const [picked, setPicked] = useState("");
  const film = films.length === 1 ? films[0] : films.find((f) => String(f.id) === picked);
  const filmId = film ? String(film.id) : "";
  const v = state.values ?? initial;

  // A new watch starts on this release's copy, or on the only copy there is.
  const copies = film?.copies ?? [];
  const suggested = copies.find((c) => c.releaseId === releaseId) ?? (copies.length === 1 ? copies[0] : undefined);
  // An echoed choice only counts for the film it was submitted with.
  const chosen = state.values && state.values.filmId !== filmId ? undefined : v.copyId;
  const copyId = chosen ?? (suggested ? String(suggested.id) : "");

  return (
    <form action={action} key={state.attempt ?? 0} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {films.length === 1 ? (
          <>
            <input type="hidden" name="filmId" value={filmId} />
            {state.errors.filmId && (
              <p className="text-xs text-danger sm:col-span-2 lg:col-span-4">{state.errors.filmId}</p>
            )}
          </>
        ) : (
          <Field label="Film" name="filmId" id={`${id}filmId`} errors={state.errors} className="sm:col-span-2 lg:col-span-4">
            <select
              id={`${id}filmId`}
              name="filmId"
              value={filmId}
              onChange={(e) => setPicked(e.target.value)}
              className="input"
            >
              <option value="">Choose…</option>
              {films.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                  {f.year ? ` (${f.year})` : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Watched on" name="watchedOn" id={`${id}watchedOn`} errors={state.errors}>
          <input id={`${id}watchedOn`} name="watchedOn" type="date" defaultValue={v.watchedOn} className="input" />
        </Field>
        <Field label="Rating" name="rating" id={`${id}rating`} errors={state.errors}>
          <select id={`${id}rating`} name="rating" defaultValue={v.rating ?? ""} className="input">
            <option value="">No rating</option>
            {RATINGS.map((r) => (
              <option key={r} value={r}>
                {starsText(r)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Watched from" name="copyId" id={`${id}copyId`} errors={state.errors} className="sm:col-span-2">
          {/* key: another film has other copies, so start from its own default */}
          <select key={filmId} id={`${id}copyId`} name="copyId" defaultValue={copyId} className="input">
            <option value="">Not one of my copies</option>
            {copies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.text}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Watch notes" name="notes" id={`${id}notes`} errors={state.errors} className="sm:col-span-2 lg:col-span-4">
          <textarea id={`${id}notes`} name="notes" rows={2} defaultValue={v.notes} className="input" />
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <SubmitButton>{submitText}</SubmitButton>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <FormMessage message={state.message} isError />
      </div>
    </form>
  );
}
