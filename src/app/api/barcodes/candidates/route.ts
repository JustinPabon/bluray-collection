import { NextRequest } from "next/server";
import { findReleasesWithoutUpc } from "@/lib/barcodes";

// GET /api/barcodes/candidates?q=… → releases with no barcode yet that match the search.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return Response.json({ results: await findReleasesWithoutUpc(q) });
}
