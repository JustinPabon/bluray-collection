import type { Metadata } from "next";
import { ScanFlow } from "@/components/scan-flow";

export const metadata: Metadata = { title: "Scan a disc · Shelf" };

export default function ScanPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Scan a disc</h1>
        <p className="text-sm text-muted">
          Point the camera at the barcode on the back of the case. Shelf checks your collection first, then UPCitemdb.
        </p>
      </div>
      <ScanFlow />
    </div>
  );
}
