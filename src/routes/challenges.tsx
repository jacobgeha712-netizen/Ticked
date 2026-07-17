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

const getChallenges = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string; status?: string }) => {
    const { getUserFromSession, getUserChallenges, getChallengeInvites } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) return null;
    const active = getUserChallenges(user.id, "active");
    const completed = getUserChallenges(user.id, "completed");
    const pending = getChallengeInvites(user.id);
    return { active, completed, pending };
  },
);

const acceptInvite = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; challengeId: string }) => {
    const { getUserFromSession, acceptChallenge } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return acceptChallenge(ctx.challengeId, user.id);
  },
);

const declineInvite = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; challengeId: string }) => {
    const { getUserFromSession, declineChallenge } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return declineChallenge(ctx.challengeId, user.id);
  },
);

export const Route = createFileRoute("/challenges")({
  component: ChallengesPage,
});

function ChallengesPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [active, setActive] = useState<any[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [completed, setCompleted] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"active" | "pending" | "completed">("active");

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    getCurrentUser({ session }).then((u) => {
      if (!u) { localStorage.removeItem("ticked_session"); navigate({ to: "/login" }); return; }
      setUser(u);
      getChallenges({ session }).then((data) => {
        if (data) { setActive(data.active); setCompleted(data.completed); setPending(data.pending); }
        setLoading(false);
      });
    });
  }, []);

  function sess() { return localStorage.getItem("ticked_session") || ""; }

  async function handleAccept(id: string) {
    await acceptInvite({ session: sess(), challengeId: id });
    setPending((prev) => prev.filter((c) => c.id !== id));
    const data = await getChallenges({ session: sess() });
    if (data) { setActive(data.active); }
  }

  async function handleDecline(id: string) {
    await declineInvite({ session: sess(), challengeId: id });
    setPending((prev) => prev.filter((c) => c.id !== id));
  }

  function daysLeft(deadline: string) {
    const diff = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
    return diff > 0 ? diff : 0;
  }

  function typeIcon(type: string) {
    switch (type) {
      case "race": return "🏁";
      case "coop": return "🤝";
      case "score": return "🏆";
      default: return "🎯";
    }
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
          <a href="/social" className="text-sm font-body text-white/70 hover:text-white">Feed</a>
          <a href="/explore" className="text-sm font-body text-white/70 hover:text-white">Explore</a>
          <a href="/my-list" className="text-sm font-body text-white/70 hover:text-white">My List</a>
        </div>
      </nav>

      <div className="max-w-lg mx-auto px-4 pt-4">
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-heading font-bold text-2xl text-deep-teal">Challenges</h1>
          <a href="/challenges/create" className="bg-deep-cosmic-purple text-white font-heading font-semibold px-4 py-2 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">+ New Challenge</a>
        </div>

        {/* Segmented Control */}
        <div className="flex bg-white rounded-lg p-1 border border-charcoal/10 mb-4 shadow-sm">
          {(["active", "pending", "completed"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 text-center py-2 px-4 rounded-md font-heading font-semibold text-sm transition-all ${
                tab === t ? "bg-deep-cosmic-purple text-white shadow-sm" : "text-charcoal/60 hover:text-charcoal/80"
              }`}>
              {t === "active" ? "Active" : t === "pending" ? "Pending" : "Completed"}
              {t === "pending" && pending.length > 0 && (
                <span className="ml-1.5 bg-white text-deep-cosmic-purple text-[10px] px-1.5 py-0.5 rounded-full font-bold">{pending.length}</span>
              )}
            </button>
          ))}
        </div>

        {/* Active Challenges */}
        {tab === "active" && (
          <div className="pb-24">
            {active.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
                <div className="w-20 h-20 rounded-full bg-vibrant-pink/10 flex items-center justify-center mb-4"><span className="text-3xl">🏁</span></div>
                <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">No active challenges</h3>
                <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Start a challenge with friends to keep each other accountable!</p>
                <a href="/challenges/create" className="mt-6 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Start One</a>
              </div>
            ) : (
              active.map((c) => (
                <a key={c.id} href={`/challenge/${c.id}`} className="block bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-3 hover:shadow-md transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{typeIcon(c.type)}</span>
                      <h3 className="font-heading font-semibold text-base text-charcoal">{c.name}</h3>
                    </div>
                    <span className="text-xs font-body text-charcoal/50">{c.participant_count || 1} players</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-body text-charcoal/60">
                    <span>By {c.creator_name}</span>
                    <span>·</span>
                    <span className="text-deep-cosmic-purple font-semibold">{daysLeft(c.deadline)} days left</span>
                  </div>
                  <div className="mt-3 h-1.5 bg-charcoal/5 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-deep-cosmic-purple to-vibrant-pink rounded-full transition-all" style={{ width: "30%" }} />
                  </div>
                </a>
              ))
            )}
          </div>
        )}

        {/* Pending Invites */}
        {tab === "pending" && (
          <div className="pb-24">
            {pending.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
                <div className="w-20 h-20 rounded-full bg-sunburst-yellow/10 flex items-center justify-center mb-4"><span className="text-3xl">📨</span></div>
                <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">No pending invites</h3>
                <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Invite friends to challenge them!</p>
                <a href="/challenges/create" className="mt-6 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Invite Friends</a>
              </div>
            ) : (
              pending.map((c) => (
                <div key={c.id} className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xl">{typeIcon(c.type)}</span>
                    <h3 className="font-heading font-semibold text-base text-charcoal">{c.name}</h3>
                  </div>
                  <p className="text-sm font-body text-charcoal/60 mb-1">
                    <strong className="text-charcoal">{c.creator_name}</strong> invited you to a challenge
                  </p>
                  <p className="text-xs font-body text-charcoal/50 mb-3">Deadline: {new Date(c.deadline).toLocaleDateString()}</p>
                  <div className="flex gap-2">
                    <button onClick={() => handleAccept(c.id)}
                      className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-4 py-2 rounded-lg hover:brightness-110 transition-all text-sm">Accept</button>
                    <button onClick={() => handleDecline(c.id)}
                      className="flex-1 border-2 border-charcoal/20 text-charcoal/60 font-heading font-semibold px-4 py-2 rounded-lg hover:border-charcoal/40 transition-all text-sm">Decline</button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Completed Challenges */}
        {tab === "completed" && (
          <div className="pb-24">
            {completed.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
                <div className="w-20 h-20 rounded-full bg-emerald/10 flex items-center justify-center mb-4"><span className="text-3xl">🏆</span></div>
                <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">No completed challenges</h3>
                <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Complete a challenge to see your results here!</p>
              </div>
            ) : (
              completed.map((c) => (
                <a key={c.id} href={`/challenge/${c.id}`} className="block bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-3 hover:shadow-md transition-all">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{typeIcon(c.type)}</span>
                      <div>
                        <h3 className="font-heading font-semibold text-base text-charcoal">{c.name}</h3>
                        <p className="text-xs font-body text-emerald mt-1">✅ Completed</p>
                      </div>
                    </div>
                    <span className="text-xs font-body text-charcoal/50">View →</span>
                  </div>
                </a>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
