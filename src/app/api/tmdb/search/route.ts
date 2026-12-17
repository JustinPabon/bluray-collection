import { NextRequest } from "next/server";
import { isTmdbConfigured, searchMovies } from "@/lib/tmdb";

// Proxies TMDB search so the API key never reaches the browser.
export async function GET(req: NextRequest) {
  if (!isTmdbConfigured()) {
    return Response.json(
      { error: "TMDB_API_KEY is not set. Add films manually instead." },
      { status: 503 },
    );
  }
  const q = req.nextUrl.searchParams.get("q") ?? "";
  try {
    return Response.json({ results: (await searchMovies(q)).slice(0, 10) });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "TMDB search failed" }, { status: 502 });
  }
}
