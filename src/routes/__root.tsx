import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import appCss from "~/styles/app.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Ticked — Tick it off your list." },
      {
        name: "description",
        content:
          "A social bucket-list app that lets you discover, plan, book, and complete life experiences with friends.",
      },
      { name: "theme-color", content: "#6200EE" },
      { property: "og:title", content: "Ticked — Tick it off your list." },
      {
        property: "og:description",
        content:
          "Discover, plan, book, and complete life experiences with friends.",
      },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@600;700;800&display=swap",
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
    ],
  }),
  notFoundComponent: () => (
    <div className="flex min-h-dvh items-center justify-center px-6">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-deep-deep-cosmic-purple-600">404</h1>
        <p className="mt-4 text-lg text-charcoal/60">
          This page hasn't been ticked off yet.
        </p>
        <a
          href="/"
          className="mt-6 inline-block rounded-full bg-deep-deep-cosmic-purple-600 px-6 py-3 font-heading font-semibold text-white transition hover:bg-deep-deep-cosmic-purple-700"
        >
          Go home
        </a>
      </div>
    </div>
  ),
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}