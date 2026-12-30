"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { acquireWish, chooseEdition, deleteWish, updateWish, wishForFilms, wishForRelease } from "@/app/actions";
import { todayLocal } from "@/lib/dates";
import type { WishItem } from "@/lib/queries";
import type { FormState } from "@/lib/validation";
import { CopyFields } from "./copy-fields";
import { FilmPicker } from "./film-picker";
import { ConfirmButton, Field, FormMessage, SubmitButton } from "./form";
import { WishFields } from "./wish-fields";

export function WishForReleaseForm({ releaseId }: { releaseId: number }) {
  const [state, action] = useActionState<FormState, FormData>(wishForRelease.bind(null, releaseId), { errors: {} });
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="space-y-4">
      <WishFields errors={state.errors} values={state.values} />
      <div className="flex items-center gap-4">
        <SubmitButton>Add to wishlist</SubmitButton>
        <FormMessage message={state.message} isError={!!state.values} />
      </div>
    </form>
  );
}

/** Wishlist one or more films, any edition. */
export function WishForFilmsForm() {
  const [added, setAdded] = useState(0);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await wishForFilms(prev, formData);
    if (!result.values) setAdded((n) => n + 1); // remounts the form, which clears the picked films
    return result;
  }, { errors: {} });
  return (
    <form action={action} key={`${added}:${JSON.stringify(state.values ?? null)}`} className="space-y-4">
      {/* Only a rejected target price or note sends the picked films back. */}
      <FilmPicker initial={pickedFilms(state.values?.films)} error={state.errors.films} />
      <WishFields errors={state.errors} values={state.values} />
      <div className="flex items-center gap-4">
        <SubmitButton>Add to wishlist</SubmitButton>
        <FormMessage message={state.message} isError={!!state.values} />
      </div>
    </form>
  );
}

/** The picker's own JSON, echoed back by a failed submit. The server validates it again on the next one. */
function pickedFilms(json: string | undefined) {
  if (!json) return [];
  try {
    const films = JSON.parse(json);
    return Array.isArray(films) ? films : [];
  } catch {
    return [];
  }
}

/** Buttons for one wishlist entry. Each form opens below the row. */
export function WishActions({ wish, knownTags }: { wish: WishItem; knownTags: string[] }) {
  // The acquire form keeps the date it was opened on, so "today" comes from the browser's clock.
  const [open, setOpen] = useState<{ form: "edit" | "edition" } | { form: "acquire"; today: string } | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn text-xs"
          aria-expanded={open?.form === "acquire"}
          onClick={() => setOpen(open?.form === "acquire" ? null : { form: "acquire", today: todayLocal() })}
        >
          Mark acquired
        </button>
        {wish.kind === "film" &&
          (wish.editions.length === 0 ? (
            <Link href={newEditionHref(wish.id)} className="btn text-xs">
              Choose edition
            </Link>
          ) : (
            <button
              type="button"
              className="btn text-xs"
              aria-expanded={open?.form === "edition"}
              onClick={() => setOpen(open?.form === "edition" ? null : { form: "edition" })}
            >
              Choose edition
            </button>
          ))}
        <button
          type="button"
          className="btn text-xs"
          aria-expanded={open?.form === "edit"}
          onClick={() => setOpen(open?.form === "edit" ? null : { form: "edit" })}
        >
          Edit wish
        </button>
        <ConfirmButton action={deleteWish.bind(null, wish.id)} confirmText={`Take "${wish.title}" off your wishlist?`}>
          Remove wish
        </ConfirmButton>
      </div>
      {open && (
        <div className="basis-full border-t border-border pt-4">
          {open.form === "edit" && <EditWishForm wish={wish} onClose={close} />}
          {open.form === "edition" && <ChooseEditionForm wish={wish} onClose={close} />}
          {open.form === "acquire" && (
            <AcquireForm wish={wish} today={open.today} knownTags={knownTags} onClose={close} />
          )}
        </div>
      )}
    </>
  );
}

function EditWishForm({ wish, onClose }: { wish: WishItem; onClose: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await updateWish(wish.id, prev, formData);
    if (!result.values) onClose();
    return result;
  }, { errors: {} });
  const current = {
    priority: String(wish.priority),
    targetPrice: wish.targetPrice?.toFixed(2) ?? "",
    notes: wish.notes ?? "",
  };
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="space-y-4">
      <WishFields errors={state.errors} values={state.values ?? current} />
      <div className="flex items-center gap-2">
        <SubmitButton>Save wish</SubmitButton>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <FormMessage message={state.message} isError />
      </div>
    </form>
  );
}

/** The add-release form set up to replace an any-edition wish with the edition entered there. */
const newEditionHref = (wishId: number) => `/releases/new?wish=${wishId}&want=1`;

/** The catalogued editions of a wished-for film. */
function EditionSelect({ wish, state }: { wish: WishItem; state: FormState }) {
  const id = useId();
  return (
    <Field label="Which edition?" name="releaseId" id={id} errors={state.errors}>
      <select
        id={id}
        name="releaseId"
        defaultValue={state.values?.releaseId ?? (wish.editions.length === 1 ? wish.editions[0].id : "")}
        className="input"
      >
        <option value="">Choose…</option>
        {wish.editions.map((e) => (
          <option key={e.id} value={e.id}>
            {e.title}, {e.text}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Narrow an any-edition wish to one edition, keeping its priority, target price and notes. */
function ChooseEditionForm({ wish, onClose }: { wish: WishItem; onClose: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await chooseEdition(wish.id, prev, formData);
    if (!result.values) onClose();
    return result;
  }, { errors: {} });
  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="space-y-4">
      <div className="space-y-1">
        <EditionSelect wish={wish} state={state} />
        <p className="text-xs text-muted">
          Not listed?{" "}
          <Link href={newEditionHref(wish.id)} className="text-accent underline">
            Add the edition you want
          </Link>
          .
        </p>
      </div>
      <div className="flex items-center gap-2">
        <SubmitButton>Wish for this one</SubmitButton>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <FormMessage message={state.message} isError />
      </div>
    </form>
  );
}

function AcquireForm({
  wish,
  today,
  knownTags,
  onClose,
}: {
  wish: WishItem;
  today: string;
  knownTags: string[];
  onClose: () => void;
}) {
  const id = useId();
  // Success redirects to the release, where the new copy is listed.
  const [state, action] = useActionState<FormState, FormData>(acquireWish.bind(null, wish.id), { errors: {} });
  const newEdition = (
    <Link href={`/releases/new?wish=${wish.id}`} className="text-accent underline">
      Add the edition you got
    </Link>
  );

  if (wish.kind === "film" && wish.editions.length === 0) {
    return (
      <p className="text-sm text-muted">
        No edition of this film is in your catalog yet. {newEdition} and it comes off the wishlist when you save.
      </p>
    );
  }

  return (
    <form action={action} key={JSON.stringify(state.values ?? null)} className="space-y-4">
      {wish.kind === "film" && (
        <div className="space-y-1">
          <EditionSelect wish={wish} state={state} />
          <p className="text-xs text-muted">Not listed? {newEdition}.</p>
        </div>
      )}
      <CopyFields errors={state.errors} values={state.values ?? { acquiredOn: today }} idPrefix={id} knownTags={knownTags} />
      <div className="flex items-center gap-2">
        <SubmitButton>Add to collection</SubmitButton>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <FormMessage message={state.message} isError />
      </div>
    </form>
  );
}
