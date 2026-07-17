import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

const signup = createServerFn({ method: "POST" }).handler(
  async (ctx: { email: string; password: string; name?: string }) => {
    const { createUser, createSession } = await import("~/lib/auth");
    const result = createUser(ctx.email, ctx.password, ctx.name || "");
    if (!result.ok) {
      return { ok: false, error: result.error } as const;
    }
    const session = createSession(result.user.id);
    return { ok: true, user: result.user, session: session.id } as const;
  },
);

export const Route = createFileRoute("/signup")({
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signup({ email, password, name });
      if (!result.ok) {
        setError(result.error || "Signup failed");
        return;
      }
      localStorage.setItem("ticked_session", result.session);
      navigate({ to: "/" });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-soft-cream">
      {/* Simple nav */}
      <nav className="border-b border-deep-cosmic-purple-100/50 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <a href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-deep-cosmic-purple-400 to-deep-cosmic-purple-600">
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
            <span className="font-heading text-lg font-bold text-charcoal">Ticked</span>
          </a>
        </div>
      </nav>

      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="text-center">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-charcoal">
              Create your account
            </h1>
            <p className="mt-2 font-body text-sm text-charcoal/60">
              Start building your bucket list with friends
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {error && (
              <div className="rounded-lg bg-red-50 px-4 py-3 font-body text-sm text-red-600">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="name"
                className="block font-body text-sm font-medium text-charcoal/70"
              >
                Name
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-charcoal/15 px-4 py-2.5 font-body text-sm text-charcoal outline-none transition focus:border-deep-cosmic-purple-500 focus:ring-2 focus:ring-deep-cosmic-purple-200"
                placeholder="Your name"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block font-body text-sm font-medium text-charcoal/70"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-charcoal/15 px-4 py-2.5 font-body text-sm text-charcoal outline-none transition focus:border-deep-cosmic-purple-500 focus:ring-2 focus:ring-deep-cosmic-purple-200"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block font-body text-sm font-medium text-charcoal/70"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-charcoal/15 px-4 py-2.5 font-body text-sm text-charcoal outline-none transition focus:border-deep-cosmic-purple-500 focus:ring-2 focus:ring-deep-cosmic-purple-200"
                placeholder="At least 6 characters"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-deep-cosmic-purple-500 px-6 py-3 font-heading text-sm font-semibold text-white shadow-sm transition hover:bg-deep-cosmic-purple-600 disabled:opacity-50"
            >
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-6 text-center font-body text-sm text-charcoal/60">
            Already have an account?{" "}
            <a
              href="/login"
              className="font-semibold text-deep-cosmic-purple-600 hover:text-deep-cosmic-purple-700"
            >
              Sign in
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}