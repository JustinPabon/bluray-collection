"use client";

import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";

type CameraState =
  | { status: "starting" }
  | { status: "running" }
  | { status: "unavailable"; message: string };

function cameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError") return "Camera permission was denied. Allow it in your browser's site settings, or type the barcode below.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found. Type the barcode below instead.";
  if (name === "NotReadableError") return "The camera is in use by another app.";
  return "Couldn't start the camera. Type the barcode below instead.";
}

/**
 * Live camera preview that reports the first retail barcode (UPC-A, EAN-13, EAN-8, UPC-E) it reads.
 * Cameras only work in a secure context: https, or http://localhost.
 */
export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onDetectedRef = useRef(onDetected);
  const [camera, setCamera] = useState<CameraState>({ status: "starting" });

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reporting a browser capability once on mount
      setCamera({
        status: "unavailable",
        message: window.isSecureContext
          ? "This browser can't use the camera. Type the barcode below instead."
          : "The camera needs HTTPS. Open Shelf over https (see the README), or type the barcode below.",
      });
      return;
    }

    let cancelled = false;
    let controls: IScannerControls | undefined;

    (async () => {
      try {
        // Loaded on demand: zxing is large and only this page needs it.
        const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (cancelled) return;

        const hints = new Map<number, unknown>([
          [
            DecodeHintType.POSSIBLE_FORMATS,
            [BarcodeFormat.UPC_A, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_E],
          ],
          [DecodeHintType.TRY_HARDER, true],
        ]);
        const reader = new BrowserMultiFormatOneDReader(hints, { delayBetweenScanAttempts: 150 });

        const c = await reader.decodeFromConstraints(
          {
            audio: false,
            video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          },
          videoRef.current!,
          (result, _err, ctl) => {
            if (!result || cancelled) return; // _err fires on every frame without a barcode
            cancelled = true;
            ctl.stop();
            navigator.vibrate?.(60);
            onDetectedRef.current(result.getText());
          },
        );
        if (cancelled) c.stop();
        else {
          controls = c;
          setCamera({ status: "running" });
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setCamera({ status: "unavailable", message: cameraError(err) });
      }
    })();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, []);

  if (camera.status === "unavailable") {
    return <p className="card p-4 text-sm text-muted">{camera.message}</p>;
  }

  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-black">
      <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" aria-label="Camera preview" />
      {/* Aiming guide: a wide box suits 1D barcodes. */}
      <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-1/3 -translate-y-1/2 rounded-md border-2 border-white/70" />
      {camera.status === "starting" && (
        <p className="absolute inset-0 grid place-items-center text-sm text-white/80">Starting camera…</p>
      )}
    </div>
  );
}
