/** Helpers for the comma-separated tags input. Pure, so they are unit-tested directly. */

/** Splits the input into finished tags and the one still being typed (after the last comma). */
export function splitTagInput(text: string): { done: string[]; partial: string } {
  const parts = text.split(",");
  const partial = parts.pop()!.trim().toLowerCase();
  const done = [...new Set(parts.map((p) => p.trim().toLowerCase()).filter(Boolean))];
  return { done, partial };
}

/**
 * Known tags worth offering: not already entered, and matching what is being typed (prefix matches first).
 * `known` should arrive most-used first; that order is kept within each group.
 */
export function suggestTags(text: string, known: string[], limit = 12): string[] {
  const { done, partial } = splitTagInput(text);
  const taken = new Set(done);
  const open = known.filter((t) => !taken.has(t) && t !== partial);
  if (!partial) return open.slice(0, limit);
  const prefix = open.filter((t) => t.startsWith(partial));
  const inner = open.filter((t) => !t.startsWith(partial) && t.includes(partial));
  return [...prefix, ...inner].slice(0, limit);
}

/** Puts `tag` in place of the partial tag being typed, leaving ", " so the next tag can follow. */
export function applyTag(text: string, tag: string): string {
  const { done } = splitTagInput(text);
  return [...done.filter((t) => t !== tag), tag].join(", ") + ", ";
}
