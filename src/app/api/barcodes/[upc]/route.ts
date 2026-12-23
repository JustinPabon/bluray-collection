import { lookupBarcode } from "@/lib/barcodes";

// GET /api/barcodes/:upc → ScanResult (see src/lib/upc.ts). A route handler rather than a
// server action because it's a read, and server actions from one page run one at a time.
export async function GET(_req: Request, ctx: RouteContext<"/api/barcodes/[upc]">) {
  const { upc } = await ctx.params;
  return Response.json(await lookupBarcode(upc));
}
