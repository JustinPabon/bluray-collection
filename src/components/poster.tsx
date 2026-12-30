/** Small film poster for list rows, with a plain block when there is none. */
export function PosterThumb({ url }: { url: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- remote TMDB thumbnails; no need for next/image here
    <img src={url} alt="" className="h-18 w-12 shrink-0 rounded object-cover" loading="lazy" />
  ) : (
    <div className="h-18 w-12 shrink-0 rounded bg-border" />
  );
}
