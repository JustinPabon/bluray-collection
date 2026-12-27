"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { assignUpc } from "@/app/actions";
import { hasValidCheckDigit, normalizeUpc, type KnownRelease, type ScanResult } from "@/lib/upc";
import { BarcodeScanner } from "./barcode-scanner";
import { SubmitButton } from "./form";

type Phase =
  | { kind: "scanning" }
  | { kind: "looking-up"; upc: string }
  | { kind: "result"; result: ScanResult }
  | { kind: "error"; message: string };

export function ScanFlow() {
  const [phase, setPhase] = useState<Phase>({ kind: "scanning" });
  const [typed, setTyped] = useState("");
  // Each scan gets a fresh scanner, so the camera restarts after "Scan another".
  const [scanKey, setScanKey] = useState(0);

  const lookUp = useCallback(async (raw: string) => {
    const upc = normalizeUpc(raw);
    if (!upc) return setPhase({ kind: "error", message: "A UPC/EAN is 8 to 14 digits." });
    if (upc.length >= 12 && !hasValidCheckDigit(upc)) {
      return setPhase({ kind: "error", message: `${upc} fails its check digit. Is there a typo?` });
    }
    setPhase({ kind: "looking-up", upc });
    try {
      const res = await fetch(`/api/barcodes/${upc}`);
      if (!res.ok) throw new Error(String(res.status));
      setPhase({ kind: "result", result: (await res.json()) as ScanResult });
    } catch {
      setPhase({ kind: "error", message: "The lookup failed. Is the server running?" });
    }
  }, []);

  function again() {
    setTyped("");
    setScanKey((k) => k + 1);
    setPhase({ kind: "scanning" });
  }

  // Next keeps this page mounted but hidden after you leave (Cache Components / <Activity>). Coming back
  // should start a new scan, not show the last result or the digits typed for it. The ref lets the
  // cleanup see the current phase; it is a no-op while still scanning (e.g. Strict Mode's extra run).
  const finished = useRef(false);
  useEffect(() => {
    finished.current = phase.kind !== "scanning" || typed !== "";
  }, [phase, typed]);
  useLayoutEffect(
    () => () => {
      if (finished.current) again();
    },
    [],
  );

  return (
    <div className="space-y-4">
      {phase.kind === "scanning" && <BarcodeScanner key={scanKey} onDetected={lookUp} />}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void lookUp(typed);
        }}
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Or type the barcode digits"
          aria-label="Barcode"
          className="input font-mono"
        />
        <button type="submit" className="btn" disabled={!typed.trim() || phase.kind === "looking-up"}>
          Look up
        </button>
      </form>

      {phase.kind === "looking-up" && (
        <p role="status" className="text-sm text-muted">
          Looking up <span className="font-mono">{phase.upc}</span>…
        </p>
      )}
      {phase.kind === "error" && (
        <div className="card flex items-center justify-between gap-4 p-4 text-sm">
          <p className="text-danger">{phase.message}</p>
          <button type="button" className="btn" onClick={again}>
            Try again
          </button>
        </div>
      )}
      {phase.kind === "result" && <ResultView result={phase.result} onAgain={again} />}
    </div>
  );
}

function newReleaseHref(params: Record<string, string | number | null | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") sp.set(k, String(v));
  return `/releases/new?${sp}`;
}

function ReleaseLine({ r }: { r: KnownRelease }) {
  return (
    <span>
      <span className="font-medium">{r.title}</span>
      <span className="block text-xs text-muted">
        {r.labelName}
        {r.lineName !== r.labelName && ` · ${r.lineName}`}
        {r.hasSpineNumbers && r.spineNumber != null && <span className="font-mono"> #{r.spineNumber}</span>}
        {` · ${r.format}`}
      </span>
    </span>
  );
}

function ResultView({ result, onAgain }: { result: ScanResult; onAgain: () => void }) {
  const scanAnother = (
    <button type="button" className="btn" onClick={onAgain}>
      Scan another
    </button>
  );

  if (result.status === "invalid") {
    return (
      <div className="card space-y-3 p-4 text-sm">
        <p className="text-danger">That doesn&apos;t look like a UPC/EAN.</p>
        {scanAnother}
      </div>
    );
  }

  if (result.status === "known") {
    return (
      <div className="card space-y-3 p-4">
        <h2 className="font-semibold">Already in Shelf</h2>
        <ul className="space-y-2">
          {result.releases.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/releases/${r.id}`} className="hover:underline">
                <ReleaseLine r={r} />
              </Link>
              <span className="shrink-0 text-xs text-muted">
                {r.copyCount === 0 ? "not owned" : r.copyCount === 1 ? "1 copy" : `${r.copyCount} copies`}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          {result.releases.length === 1 && (
            <Link href={`/releases/${result.releases[0].id}#add-copy`} className="btn btn-primary">
              Add a copy
            </Link>
          )}
          {scanAnother}
        </div>
      </div>
    );
  }

  const { upc } = result;
  const guess = result.status === "hint" ? result.guess : null;
  const unknownText = {
    "not-found": "UPCitemdb doesn't know this barcode. That's common for boutique labels.",
    "rate-limited": "UPCitemdb's free daily limit is used up, so this wasn't looked up. Try again tomorrow, or add it by hand.",
    error: "UPCitemdb couldn't be reached, so this wasn't looked up.",
  };

  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-4">
        <div className="text-xs text-muted">
          Barcode <span className="font-mono">{upc}</span>
        </div>
        {result.status === "hint" ? (
          <>
            <h2 className="font-semibold">{result.product.title}</h2>
            <p className="text-xs text-muted">
              {result.product.brand && <>{result.product.brand} · </>}
              {result.source === "cache" ? "from an earlier UPCitemdb lookup" : "from UPCitemdb"}. Retail listings
              are often wrong about boutique details, so check the form.
            </p>
            <div className="flex flex-wrap gap-1">
              <span className="chip">Film: {result.guess.title}{result.guess.year ? ` (${result.guess.year})` : ""}</span>
              {result.guess.format && <span className="chip">{result.guess.format}</span>}
              {result.guess.editionType && <span className="chip">{result.guess.editionType}</span>}
              {result.guess.lineId == null && <span className="chip">label not recognized</span>}
            </div>
          </>
        ) : (
          <p className="text-sm">{unknownText[result.reason]}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Link
            href={newReleaseHref({
              upc,
              title: guess?.title,
              year: guess?.year,
              lineId: guess?.lineId,
              format: guess?.format,
              edition: guess?.editionType,
            })}
            className="btn btn-primary"
          >
            Add as a new release
          </Link>
          {scanAnother}
        </div>
      </div>
      <AttachToExisting upc={upc} initialQuery={guess?.title ?? ""} />
    </div>
  );
}

/** Search releases that have no barcode yet, and store this one on the chosen release. */
function AttachToExisting({ upc, initialQuery }: { upc: string; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<KnownRelease[] | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const q = query.trim();
    const id = ++requestId.current;
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/barcodes/candidates?q=${encodeURIComponent(q)}`);
        const body = (await res.json()) as { results: KnownRelease[] };
        if (id === requestId.current) setResults(body.results);
      } catch {
        if (id === requestId.current) setResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const shown = query.trim().length >= 2 ? results : null;

  return (
    <div className="card space-y-3 p-4">
      <div>
        <h2 className="font-semibold">Already added it by hand?</h2>
        <p className="text-xs text-muted">Attach this barcode to the release, and the next scan will find it.</p>
      </div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search releases without a barcode"
        aria-label="Search releases without a barcode"
        className="input"
      />
      {shown && shown.length === 0 && <p className="text-sm text-muted">No releases without a barcode match.</p>}
      {shown && shown.length > 0 && (
        <ul className="divide-y divide-border">
          {shown.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <ReleaseLine r={r} />
              <form action={assignUpc.bind(null, r.id, upc)}>
                <SubmitButton pendingText="Saving…">Use this one</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
