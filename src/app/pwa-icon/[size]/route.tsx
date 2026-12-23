import { appIcon } from "@/lib/app-icon";

const SIZES = ["192", "512"] as const;

// Prerendered at build time: one PNG per size the manifest lists.
export function generateStaticParams() {
  return SIZES.map((size) => ({ size }));
}

export async function GET(_req: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const { size } = await ctx.params;
  if (!SIZES.includes(size as (typeof SIZES)[number])) return new Response("Not found", { status: 404 });
  return appIcon(Number(size));
}
