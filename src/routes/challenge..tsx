import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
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

const getChallengeDetail = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string; challengeId: string }) => {
    const { getUserFromSession, getChallenge } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) return null;
    return getChallenge(ctx.challengeId, user.id);
  },
);

const completeItem = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; itemId: string }) => {
    const { getUserFromSession, completeChallengeItem } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return completeChallengeItem(ctx.itemId, user.id);
  },
);

const addItem = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; challengeId: string; title: string }) => {
    const { getUserFromSession, addChallengeItem } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return addChallengeItem(ctx.challengeId, user.id, ctx.title);
  },
);

export const Route = createFileRoute("/challenge/")({
  component: ChallengeDetailPage,
});

function ChallengeDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams({ from: "/challenge/$id" });
  const [user, setUser] = useState<User | null>(null);
  const [challenge, setChallenge] = useState<any>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemTitle, setNewItemTitle] = useState("");
  const [celebration, setCelebration] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    getCurrentUser({ session }).then((u) => {
      if (!u) { localStorage.removeItem("ticked_session"); navigate({ to: "/login" }); return; }
      setUser(u);
      loadChallenge(session);
    });
  }, [id]);

  function sess() { return localStorage.getItem("ticked_session") || ""; }

  async function loadChallenge(session?: string) {
    const s = session || sess();
    const data = await getChallengeDetail({ session: s, challengeId: id });
    if (data) {
      setChallenge(data.challenge);
      setParticipants(data.participants);
      setItems(data.items);
      if (data.challenge.status === "completed") setCelebration(true);
    }
    setLoading(false);
  }

  async function handleCompleteItem(itemId: string) {
    await completeItem({ session: sess(), itemId });
    loadChallenge();
  }

  async function handleAddItem() {
    if (!newItemTitle.trim()) return;
    await addItem({ session: sess(), challengeId: id, title: newItemTitle.trim() });
    setNewItemTitle("");
    setShowAddItem(false);
    loadChallenge();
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

  function getWinner() {
    if (challenge?.type === "coop") return "Everyone! 🤝";
    const sorted = [...participants].sort((a, b) => b.score - a.score);
    return sorted[0]?.user_name || "Unknown";
  }

  if (loading) {
    return <div className="min-h-screen bg-soft-cream flex items-center justify-center"><div className="animate-spin w-8 h-8 border-2 border-deep-cosmic-purple border-t-transparent rounded-full" /></div>;
  }

  if (!challenge) {
    return <div className="min-h-screen bg-soft-cream flex items-center justify-center"><p className="text-charcoal/60">Challenge not found</p></div>;
  }

  const currentUser = user;
  const myProgress = participants.find((p) => p.user_id === currentUser?.id)?.progress || 0;
  const isCompleted = challenge.status === "completed";

  return (
    <div className="min-h-screen bg-soft-cream">
      <nav className="bg-deep-teal text-white px-4 py-3 flex items-center justify-between">
        <a href="/challenges" className="flex items-center gap-2">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
          <span className="font-heading font-bold text-lg">Back</span>
        </a>
        <span className="font-heading font-semibold text-sm text-white/70">{typeIcon(challenge.type)} {challenge.type}</span>
      </nav>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24">
        {/* Header */}
        <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4">
          <h1 className="font-heading font-bold text-xl text-deep-teal">{challenge.name}</h1>
          <div className="flex items-center gap-3 mt-2 text-sm font-body text-charcoal/60">
            <span>By {challenge.creator_name}</span>
            <span>·</span>
            {isCompleted ? (
              <span className="text-emerald font-semibold">✅ Completed</span>
            ) : (
              <span className="text-deep-cosmic-purple font-semibold">{daysLeft(challenge.deadline)} days left</span>
            )}
          </div>

          {/* Countdown timer */}
          {!isCompleted && (
            <div className="mt-3 flex items-center gap-2 bg-deep-cosmic-purple/5 rounded-lg p-3">
              <span className="text-xl">⏰</span>
              <div className="flex-1">
                <p className="text-xs font-body text-charcoal/60">Time remaining</p>
                <p className="font-heading font-bold text-lg text-deep-cosmic-purple">{daysLeft(challenge.deadline)} days</p>
              </div>
            </div>
          )}
        </div>

        {/* Versus Section */}
        <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4">
          <div className="flex items-center justify-center gap-4 mb-4">
            {participants.slice(0, 4).map((p, i) => (
              <div key={p.id} className="flex flex-col items-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-heading font-bold text-sm ${
                  i === 0 ? "bg-gradient-to-br from-deep-cosmic-purple to-deep-teal" : "bg-gradient-to-br from-vibrant-pink to-sunburst-yellow"
                }`}>
                  {(p.user_name || "U")[0].toUpperCase()}
                </div>
                <p className="text-xs font-heading font-medium text-charcoal mt-1 truncate max-w-[80px] text-center">{p.user_name?.split(" ")[0]}</p>
              </div>
            ))}
          </div>

          {/* Progress bars */}
          <div className="space-y-2">
            {participants.map((p) => (
              <div key={p.id}>
                <div className="flex items-center justify-between text-xs font-body mb-1">
                  <span className={`font-heading font-semibold ${p.user_id === currentUser?.id ? "text-deep-cosmic-purple" : "text-charcoal"}`}>
                    {p.user_name} {p.user_id === currentUser?.id ? "(You)" : ""}
                  </span>
                  <span className="text-charcoal/60">{p.progress}% · {p.score} pts</span>
                </div>
                <div className="h-2 bg-charcoal/5 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${
                    p.user_id === currentUser?.id ? "bg-gradient-to-r from-deep-cosmic-purple to-sunburst-yellow" : "bg-gradient-to-r from-vibrant-pink to-deep-teal"
                  }`} style={{ width: `${p.progress}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Item List */}
        {items.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4">
            <h3 className="font-heading font-semibold text-sm text-deep-teal mb-3">Challenge Items</h3>
            <div className="space-y-2">
              {items.map((item) => {
                const myItem = item.user_id === currentUser?.id;
                return (
                  <div key={item.id} className={`flex items-center gap-3 p-2 rounded-lg ${myItem ? "bg-deep-cosmic-purple/5" : "bg-charcoal/5"}`}>
                    {myItem ? (
                      <button onClick={() => !item.completed && handleCompleteItem(item.id)}
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                          item.completed ? "bg-emerald border-emerald" : "border-charcoal/30 hover:border-deep-cosmic-purple"
                        }`}>
                        {item.completed && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>}
                      </button>
                    ) : (
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                        item.completed ? "bg-emerald border-emerald" : "border-charcoal/20"
                      }`}>
                        {item.completed && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-body ${item.completed ? "line-through text-charcoal/40" : "text-charcoal"}`}>{item.title}</p>
                    </div>
                    <span className="text-xs font-body text-charcoal/40">{myItem ? "You" : participants.find(p => p.user_id === item.user_id)?.user_name?.split(" ")[0]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        {!isCompleted && (
          <div className="flex gap-3">
            <button onClick={() => setShowAddItem(!showAddItem)}
              className="flex-1 border-2 border-vibrant-pink/30 text-vibrant-pink font-heading font-semibold px-4 py-2.5 rounded-lg hover:border-vibrant-pink/60 transition-all text-sm">
              🎯 Add Item
            </button>
            <button
              className="flex-1 bg-gradient-to-r from-vibrant-pink to-deep-cosmic-purple text-white font-heading font-semibold px-4 py-2.5 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">
              📣 Send Taunt
            </button>
          </div>
        )}

        {showAddItem && (
          <div className="mt-3 bg-white rounded-xl shadow-sm border border-black/5 p-4">
            <h3 className="font-heading font-semibold text-sm text-deep-teal mb-3">Add New Item</h3>
            <div className="flex gap-2">
              <input type="text" placeholder="Item title..." value={newItemTitle} onChange={(e) => setNewItemTitle(e.target.value)}
                className="flex-1 px-4 py-2.5 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-deep-cosmic-purple/50" />
              <button onClick={handleAddItem} disabled={!newItemTitle.trim()}
                className="bg-deep-cosmic-purple text-white font-heading font-semibold px-4 py-2 rounded-lg hover:brightness-110 transition-all text-sm disabled:opacity-50">Add</button>
            </div>
          </div>
        )}

        {/* Celebration Overlay */}
        {celebration && isCompleted && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center px-4">
            <div className="bg-white rounded-2xl p-8 w-full max-w-sm text-center shadow-2xl">
              <div className="text-6xl mb-4">🏆</div>
              <h2 className="font-heading font-bold text-2xl text-deep-teal">
                {challenge.type === "coop" ? "You both finished! 🎉" : `${getWinner()} Wins!`}
              </h2>
              <p className="text-sm font-body text-charcoal/60 mt-2 mb-6">
                {challenge.type === "race" && `${getWinner()} completed the challenge first!`}
                {challenge.type === "coop" && "Great teamwork! Everyone completed all items."}
                {challenge.type === "score" && `${getWinner()} scored the most points!`}
              </p>
              <div className="space-y-3">
                {participants.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm font-body">
                    <span className="font-heading font-semibold text-charcoal">{p.user_name}</span>
                    <span className="text-charcoal/60">{p.score} pts · {p.progress}%</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-3 mt-6">
                <a href="/challenges" className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Done</a>
                <button onClick={() => setCelebration(false)} className="flex-1 border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-3 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">Rematch</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
