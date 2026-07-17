import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "~/lib/types";

const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    if (!ctx.session) return null;
    const { getUserFromSession } = await import("~/lib/auth");
    return getUserFromSession(ctx.session);
  },
);

const logout = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string }) => {
    const { deleteSession } = await import("~/lib/auth");
    deleteSession(ctx.session);
    return { ok: true };
  },
);

const joinWaitlist = createServerFn({ method: "POST" }).handler(
  async (ctx: { email: string }) => {
    const { joinWaitlist: join } = await import("~/lib/auth");
    return join(ctx.email);
  },
);

const getWaitlistCount = createServerFn({ method: "GET" }).handler(
  async () => {
    const { getWaitlistCount } = await import("~/lib/auth");
    return getWaitlistCount();
  },
);

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [waitlistCount, setWaitlistCount] = useState(500);

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) {
      setLoading(false);
      return;
    }
    getCurrentUser({ session })
      .then((u) => setUser(u))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Fetch actual waitlist count
  useEffect(() => {
    getWaitlistCount().then((c) => setWaitlistCount(c));
  }, []);

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const result = await joinWaitlist({ email: email.trim() });
      setStatus(result);
      if (result.ok) {
        setEmail("");
        setWaitlistCount((c) => c + 1);
      }
    } catch {
      setStatus({ ok: false, message: "Something went wrong. Try again." });
    }
    setSubmitting(false);
  }

  async function handleLogout() {
    const session = localStorage.getItem("ticked_session");
    if (session) {
      await logout({ session });
      localStorage.removeItem("ticked_session");
    }
    setUser(null);
  }
  return (
    <div className="flex min-h-dvh flex-col bg-soft-cream">
      {/* Navigation */}
      <nav className="fixed top-0 z-50 w-full border-b border-deep-cosmic-purple-100/50 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <a href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-deep-cosmic-purple-400 to-deep-cosmic-purple-600 shadow-lg shadow-deep-cosmic-purple-200">
              <svg
                className="h-5 w-5 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={3}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </div>
            <span className="font-heading text-xl font-bold tracking-tight text-charcoal">
              Ticked
            </span>
          </a>
          <div className="flex items-center gap-4">
            <a
              href="#features"
              className="hidden text-sm font-medium text-charcoal/60 transition hover:text-charcoal sm:block"
            >
              Features
            </a>
            {user ? (
              <div className="flex items-center gap-3">
                <a
                  href="/explore"
                  className="hidden text-sm font-medium text-charcoal/60 hover:text-deep-cosmic-purple sm:block"
                >
                  Explore
                </a>
                <a
                  href="/challenges"
                  className="hidden text-sm font-medium text-charcoal/60 hover:text-deep-cosmic-purple sm:block"
                >
                  Challenges
                </a>
                <a
                  href="/my-list"
                  className="hidden text-sm font-medium text-deep-cosmic-purple hover:text-deep-cosmic-purple/80 sm:block"
                >
                  My List
                </a>
                <span className="hidden text-sm font-medium text-charcoal/60 sm:block">
                  {user.name || user.email}
                </span>
                <button
                  onClick={handleLogout}
                  className="rounded-full border border-charcoal/20 px-4 py-2 text-sm font-medium text-charcoal/70 transition hover:border-charcoal/40 hover:bg-white"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <>
                <a
                  href="/login"
                  className="hidden text-sm font-medium text-charcoal/60 transition hover:text-charcoal sm:block"
                >
                  Sign in
                </a>
                <a
                  href="/signup"
                  className="rounded-full bg-deep-cosmic-purple-500 px-5 py-2.5 text-sm font-heading font-semibold text-white shadow-sm transition hover:bg-deep-cosmic-purple-600 hover:shadow-md"
                >
                  Get Started Free
                </a>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 pt-20">
        {/* Background gradient */}
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-40 right-0 h-[500px] w-[500px] rounded-full bg-gradient-to-bl from-deep-cosmic-purple-100/60 to-transparent blur-3xl" />
          <div className="absolute -bottom-40 left-0 h-[400px] w-[400px] rounded-full bg-gradient-to-tr from-accent-100/50 to-transparent blur-3xl" />
        </div>

        {/* Announcement badge */}
        <a
          href="#waitlist"
          className="group mb-8 inline-flex items-center gap-2 rounded-full border border-deep-cosmic-purple-200 bg-white px-4 py-1.5 text-sm font-medium text-deep-cosmic-purple-700 shadow-sm transition hover:border-deep-cosmic-purple-300 hover:text-deep-cosmic-purple-800"
        >
          <span className="flex h-2 w-2 rounded-full bg-deep-cosmic-purple-500" />
          Early access is now open
          <svg
            className="h-4 w-4 transition group-hover:translate-x-0.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
            />
          </svg>
        </a>

        {/* Hero headline */}
        <h1 className="max-w-4xl text-center font-heading text-5xl font-extrabold leading-[1.1] tracking-tight text-charcoal sm:text-6xl md:text-7xl">
          Your Life.
          <br />
          <span className="bg-gradient-to-r from-deep-cosmic-purple-500 to-deep-cosmic-purple-700 bg-clip-text text-transparent">
            Tick it off your list.
          </span>
        </h1>

        <p className="mt-6 max-w-2xl text-center font-body text-lg leading-relaxed text-charcoal/60 sm:text-xl">
          The social bucket-list app that helps you discover, plan, book, and
          complete life experiences — then share the story with the people who
          matter.
        </p>

        {/* CTA buttons */}
        <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
          <a
            href="#waitlist"
            className="inline-flex items-center gap-2 rounded-full bg-deep-cosmic-purple-500 px-8 py-3.5 font-heading text-base font-semibold text-white shadow-lg shadow-deep-cosmic-purple-200 transition hover:bg-deep-cosmic-purple-600 hover:shadow-xl"
          >
            Join the Waitlist
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
              />
            </svg>
          </a>
          <a
            href="#features"
            className="inline-flex items-center gap-2 rounded-full border border-charcoal/20 bg-white px-8 py-3.5 font-heading text-base font-semibold text-charcoal/70 transition hover:border-charcoal/40 hover:bg-white"
          >
            See How It Works
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m4.5 5.25 7.5 7.5 7.5-7.5m-15 6 7.5 7.5 7.5-7.5"
              />
            </svg>
          </a>
        </div>

        {/* Social proof */}
        <div className="mt-16 flex items-center gap-8 text-sm text-charcoal/40">
          <div className="flex -space-x-2">
            {["#6200EE", "#004E64", "#FFD166", "#06D6A0", "#FF6B9D"].map(
              (color, i) => (
                <div
                  key={i}
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-soft-cream text-[10px] font-bold text-white"
                  style={{ backgroundColor: color }}
                >
                  {["JD", "AK", "ML", "TR", "SP"][i]}
                </div>
              ),
            )}
          </div>
          <span className="hidden text-charcoal/50 sm:block">
            Join <strong className="text-charcoal">{waitlistCount.toLocaleString()}+</strong> early adopters
          </span>
        </div>
      </section>

      {/* Features Section */}
      <section
        id="features"
        className="relative border-t border-deep-cosmic-purple-100/50 bg-deep-cosmic-purple-50/30 px-6 py-24 sm:py-32"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full bg-deep-cosmic-purple-100 px-3.5 py-1.5 font-heading text-sm font-medium text-deep-cosmic-purple-700">
              Everything you need
            </span>
            <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-charcoal sm:text-4xl">
              Your bucket list, supercharged
            </h2>
            <p className="mt-4 font-body text-lg text-charcoal/60">
              Ticked turns your list of dreams into a living story — with the
              tools to make them happen and the friends to share them with.
            </p>
          </div>

          <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {/* Feature 1 — Discover */}
            <div className="group relative rounded-2xl border border-deep-cosmic-purple-100/60 bg-white p-8 shadow-sm transition hover:shadow-md">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-deep-cosmic-purple-100 to-deep-cosmic-purple-200 text-deep-cosmic-purple-600 shadow-sm">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                  />
                </svg>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Discover Experiences
              </h3>
              <p className="mt-3 font-body text-sm leading-relaxed text-charcoal/60">
                Browse curated adventures, events, and trips — from weekend
                getaways to once-in-a-lifetime experiences. Coming across
                something new is the first step.
              </p>
            </div>

            {/* Feature 2 — Plan */}
            <div className="group relative rounded-2xl border border-deep-cosmic-purple-100/60 bg-white p-8 shadow-sm transition hover:shadow-md">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-accent-100 to-accent-200 text-accent-700 shadow-sm">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                  />
                </svg>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Plan & Organize
              </h3>
              <p className="mt-3 font-body text-sm leading-relaxed text-charcoal/60">
                Keep multiple lists — solo adventures, group trips, life goals.
                Set deadlines, get AI recommendations, and track progress toward
                crossing each item off.
              </p>
            </div>

            {/* Feature 3 — Book */}
            <div className="group relative rounded-2xl border border-deep-cosmic-purple-100/60 bg-white p-8 shadow-sm transition hover:shadow-md">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-600 shadow-sm">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z"
                  />
                </svg>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Book Instantly
              </h3>
              <p className="mt-3 font-body text-sm leading-relaxed text-charcoal/60">
                Book trips, events, and experiences directly through Ticked. No
                tab-hopping. One seamless flow from "want to do" to "locked in."
              </p>
            </div>

            {/* Feature 4 — Complete */}
            <div className="group relative rounded-2xl border border-deep-cosmic-purple-100/60 bg-white p-8 shadow-sm transition hover:shadow-md">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-vibrant-pink-100 to-vibrant-pink-200 text-vibrant-pink-600 shadow-sm">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                  />
                </svg>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Check It Off
              </h3>
              <p className="mt-3 font-body text-sm leading-relaxed text-charcoal/60">
                That satisfying moment. Mark items complete, capture the memory
                with photos, and track your lifetime stats. Every checkmark is a
                story.
              </p>
            </div>

            {/* Feature 5 — Share */}
            <div className="group relative rounded-2xl border border-deep-cosmic-purple-100/60 bg-white p-8 shadow-sm transition hover:shadow-md">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-pink-100 to-pink-200 text-pink-600 shadow-sm">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z"
                  />
                </svg>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Share with Friends
              </h3>
              <p className="mt-3 font-body text-sm leading-relaxed text-charcoal/60">
                Post your completed items to your social feed. React, comment,
                and get inspired by what your friends are ticking off. Your list
                becomes a story.
              </p>
            </div>

            {/* Feature 6 — Challenges */}
            <div className="group relative rounded-2xl border border-deep-cosmic-purple-100/60 bg-white p-8 shadow-sm transition hover:shadow-md">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-accent-100 to-accent-200 text-accent-700 shadow-sm">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 0 1-.982-3.172M9.497 14.25a7.454 7.454 0 0 0 .981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 0 0 7.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M18.75 4.236c.982.143 1.954.317 2.916.52A6.003 6.003 0 0 1 16.27 9.728M18.75 4.236V4.5c0 2.108-.966 3.99-2.48 5.228m0 0a6.023 6.023 0 0 1-2.77.896m0 0a6.022 6.022 0 0 1-2.77-.896"
                  />
                </svg>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Friend Challenges
              </h3>
              <p className="mt-3 font-body text-sm leading-relaxed text-charcoal/60">
                Create group goals, compete with friends, or collaborate on
                shared bucket lists. Nothing keeps you accountable like a little
                friendly rivalry.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="px-6 py-24 sm:py-32">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full bg-accent-100 px-3.5 py-1.5 font-heading text-sm font-medium text-accent-700">
              Simple flow
            </span>
            <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-charcoal sm:text-4xl">
              From dream to done, in four steps
            </h2>
          </div>

          <div className="mt-16 grid gap-8 md:grid-cols-4">
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-deep-cosmic-purple-100 to-deep-cosmic-purple-200 text-deep-cosmic-purple-600 shadow-sm">
                <span className="text-2xl font-bold">01</span>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Add to list
              </h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-charcoal/60">
                Spot something you want to do? Save it to your bucket list in one tap.
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-600 shadow-sm">
                <span className="text-2xl font-bold">02</span>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Book it
              </h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-charcoal/60">
                Book flights, hotels, events, or experiences without leaving the app.
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-vibrant-pink-100 to-vibrant-pink-200 text-vibrant-pink-600 shadow-sm">
                <span className="text-2xl font-bold">03</span>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Go live
              </h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-charcoal/60">
                Complete the experience, capture the moment with a photo journal.
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-100 to-pink-200 text-pink-600 shadow-sm">
                <span className="text-2xl font-bold">04</span>
              </div>
              <h3 className="font-heading text-lg font-semibold text-charcoal">
                Share the story
              </h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-charcoal/60">
                Post your achievement to your social feed. Inspire your friends to tick their own.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA / Waitlist Section */}
      <section
        id="waitlist"
        className="relative isolate overflow-hidden bg-gradient-to-br from-teal-800 to-teal-900 px-6 py-24 sm:py-32"
      >
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -right-20 -top-20 h-[400px] w-[400px] rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 h-[300px] w-[300px] rounded-full bg-white/5 blur-3xl" />
        </div>

        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Ready to start ticking?
          </h2>
          <p className="mt-4 font-body text-lg leading-relaxed text-teal-100">
            Join the early access waitlist. Be the first to discover, book, and
            share life's best experiences.
          </p>

          <form onSubmit={handleJoin} className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="flex-1 rounded-full border border-white/20 bg-white/10 px-5 py-3 font-body text-sm text-white placeholder-teal-200 outline-none backdrop-blur-sm transition focus:border-white/50 focus:bg-white/20"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-deep-cosmic-purple-500 px-6 py-3 font-heading text-sm font-semibold text-white shadow-lg transition hover:bg-deep-cosmic-purple-600 hover:shadow-xl disabled:opacity-50"
            >
              {submitting ? "Joining..." : "Join Now"}
            </button>
          </form>

          {status && (
            <div className={`mx-auto mt-4 max-w-md rounded-full px-4 py-2 text-center text-sm font-body ${
              status.ok ? "bg-emerald/20 text-emerald-100" : "bg-red-500/20 text-red-200"
            }`}>
              {status.message}
            </div>
          )}

          <p className="mt-4 font-body text-sm text-teal-200">
            No spam. Unsubscribe anytime. Join <strong>{waitlistCount.toLocaleString()}+</strong> early adopters.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-deep-cosmic-purple-100/50 bg-white px-6 py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-deep-cosmic-purple-400 to-deep-cosmic-purple-600">
              <svg
                className="h-4 w-4 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={3}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </div>
            <span className="font-heading text-sm font-semibold text-charcoal">Ticked</span>
          </div>
          <p className="font-body text-sm text-charcoal/50">
            &copy; {new Date().getFullYear()} Ticked. Tick it off your list.
          </p>
          <div className="flex gap-6 font-body text-sm text-charcoal/50">
            <a href="#" className="transition hover:text-charcoal">
              Privacy
            </a>
            <a href="#" className="transition hover:text-charcoal">
              Terms
            </a>
            <a href="#" className="transition hover:text-charcoal">
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}