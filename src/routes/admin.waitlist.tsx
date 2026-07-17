import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState, useEffect } from "react";
import type { User } from "~/lib/types";

const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    if (!ctx.session) return null;
    const { getUserFromSession } = await import("~/lib/auth");
    return getUserFromSession(ctx.session);
  },
);

const getEmails = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    const { getUserFromSession, getWaitlistEmails } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) return null;
    // Only the first user (or any authenticated user) can view the waitlist
    return getWaitlistEmails();
  },
);

export const Route = createFileRoute("/admin/waitlist")({
  component: AdminWaitlistPage,
});

function AdminWaitlistPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [emails, setEmails] = useState<{ id: string; email: string; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    getCurrentUser({ session }).then((u) => {
      if (!u) { localStorage.removeItem("ticked_session"); navigate({ to: "/login" }); return; }
      setUser(u);
      getEmails({ session }).then((data) => {
        if (data) setEmails(data);
        setLoading(false);
      });
    });
  }, []);

  function exportCSV() {
    const header = "Email,Date Joined\n";
    const rows = emails.map((e) => `${e.email},${new Date(e.created_at).toISOString().split("T")[0]}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ticked-waitlist-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyAll() {
    const text = emails.map((e) => e.email).join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  if (loading) {
    return <div className="min-h-screen bg-soft-cream flex items-center justify-center"><div className="animate-spin w-8 h-8 border-2 border-deep-cosmic-purple border-t-transparent rounded-full" /></div>;
  }

  return (
    <div className="min-h-screen bg-soft-cream">
      <nav className="bg-deep-teal text-white px-4 py-3 flex items-center justify-between">
        <a href="/" className="flex items-center gap-2">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          <span className="font-heading font-bold text-lg">Ticked</span>
        </a>
        <div className="flex items-center gap-3">
          {user && <span className="text-sm font-body text-white/80">{user.name || user.email}</span>}
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-4 pt-6 pb-24">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="font-heading font-bold text-2xl text-deep-teal">Waitlist Admin</h1>
            <p className="text-sm font-body text-charcoal/60 mt-1">{emails.length} email{emails.length !== 1 ? "s" : ""} collected</p>
          </div>
          <div className="flex gap-3">
            <button onClick={copyAll}
              className="border-2 border-deep-teal text-deep-teal font-heading font-semibold px-4 py-2 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">
              {copied ? "✅ Copied!" : "Copy All"}
            </button>
            <button onClick={exportCSV}
              className="bg-deep-cosmic-purple text-white font-heading font-semibold px-4 py-2 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">
              Export CSV
            </button>
          </div>
        </div>

        {emails.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
            <div className="w-20 h-20 rounded-full bg-deep-cosmic-purple/10 flex items-center justify-center mb-4"><span className="text-3xl">📧</span></div>
            <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">No waitlist signups yet</h3>
            <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Share the landing page to start collecting emails.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-black/5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-deep-cosmic-purple/5 border-b border-black/5">
                    <th className="text-left px-4 py-3 font-heading font-semibold text-xs text-charcoal/60 uppercase tracking-wider">#</th>
                    <th className="text-left px-4 py-3 font-heading font-semibold text-xs text-charcoal/60 uppercase tracking-wider">Email</th>
                    <th className="text-left px-4 py-3 font-heading font-semibold text-xs text-charcoal/60 uppercase tracking-wider">Date Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {emails.map((e, i) => (
                    <tr key={e.id} className="border-b border-black/5 hover:bg-deep-cosmic-purple/5 transition-colors">
                      <td className="px-4 py-3 text-sm font-body text-charcoal/50">{i + 1}</td>
                      <td className="px-4 py-3 text-sm font-body text-charcoal font-medium">{e.email}</td>
                      <td className="px-4 py-3 text-sm font-body text-charcoal/60">{new Date(e.created_at).toLocaleDateString()} {new Date(e.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}