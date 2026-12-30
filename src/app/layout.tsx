import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Shelf: Blu-ray Collection",
  description: "A collection manager for boutique Blu-ray releases",
  appleWebApp: { capable: true, title: "Shelf", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1917" },
  ],
};

const NAV = [
  ["/", "Collection"],
  ["/shelf", "Shelf view"],
  ["/spines", "Spines"],
  ["/wishlist", "Wishlist"],
  ["/watches", "Watch log"],
  ["/stats", "Stats"],
  ["/labels", "Labels"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-border bg-surface">
          <nav className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 text-sm sm:gap-6">
            <Link href="/" className="text-base font-semibold tracking-tight">
              Shelf
            </Link>
            {/* Scrolls sideways on narrow phones rather than wrapping the header. */}
            <div className="-my-2 flex min-w-0 flex-1 gap-4 overflow-x-auto py-2 whitespace-nowrap sm:gap-6">
              {NAV.map(([href, text]) => (
                <Link key={href} href={href} className="text-muted hover:text-foreground">
                  {text}
                </Link>
              ))}
            </div>
            <Link href="/scan" className="btn">
              Scan
            </Link>
            <Link href="/releases/new" className="btn btn-primary">
              + Add<span className="hidden sm:inline">&nbsp;release</span>
            </Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        {/* Required by TMDB's terms: keep the notice's wording and the logo file unmodified, smaller than our own name. */}
        <footer className="border-t border-border bg-surface">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 text-xs text-muted">
            <h2 className="font-medium">Credits</h2>
            <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG; no need for next/image here */}
              <img src="/tmdb-logo.svg" alt="TMDB" width={92} height={12} />
            </a>
            <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
