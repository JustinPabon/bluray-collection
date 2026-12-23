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
            <Link href="/" className="text-muted hover:text-foreground">
              Collection
            </Link>
            <Link href="/labels" className="text-muted hover:text-foreground">
              Labels
            </Link>
            <Link href="/scan" className="btn ml-auto">
              Scan
            </Link>
            <Link href="/releases/new" className="btn btn-primary">
              + Add<span className="hidden sm:inline">&nbsp;release</span>
            </Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
