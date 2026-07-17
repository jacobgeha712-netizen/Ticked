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

const getUsersList = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string; search?: string }) => {
    const { getUserFromSession, getUsers } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) return [];
    const users = getUsers(ctx.search);
    return users.filter((u: any) => u.id !== user.id);
  },
);

const createChallenge = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; name: string; type: string; deadline: string; participantIds: string[]; itemTitles: string[] }) => {
    const { getUserFromSession, createChallenge: createCh } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return createCh(user.id, ctx.name, ctx.type, ctx.deadline, ctx.participantIds, ctx.itemTitles);
  },
);

export const Route = createFileRoute("/challenges/create")({
  component: CreateChallengePage,
});

const CHALLENGE_TYPES = [
  { value: "race", label: "Race", emoji: "🏁", desc: "First to complete all items wins" },
  { value: "coop", label: "Co-op", emoji: "🤝", desc: "Work together to complete all items" },
  { value: "score", label: "Score", emoji: "🏆", desc: "Each item has points, highest score wins" },
];

function CreateChallengePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [step, setStep] = useState(1);
  const [type, setType] = useState("race");
  const [search, setSearch] = useState("");
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<any[]>([]);
  const [itemTitles, setItemTitles] = useState<string[]>([""]);
  const [name, setName] = useState("Adventure Challenge");
  const [deadline, setDeadline] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    getCurrentUser({ session }).then((u) => {
      if (!u) { localStorage.removeItem("ticked_session"); navigate({ to: "/login" }); return; }
      setUser(u);
      getUsersList({ session }).then(setAllUsers);
    });
  }, []);

  function sess() { return localStorage.getItem("ticked_session") || ""; }

  useEffect(() => {
    if (search.trim()) {
      getUsersList({ session: sess(), search }).then(setAllUsers);
    } else {
      getUsersList({ session: sess() }).then(setAllUsers);
    }
  }, [search]);

  function toggleUser(u: any) {
    if (selectedUsers.find((su) => su.id === u.id)) {
      setSelectedUsers((prev) => prev.filter((su) => su.id !== u.id));
    } else {
      setSelectedUsers((prev) => [...prev, u]);
    }
  }

  function addItemField() {
    setItemTitles((prev) => [...prev, ""]);
  }

  function updateItem(index: number, value: string) {
    setItemTitles((prev) => prev.map((t, i) => i === index ? value : t));
  }

  function removeItem(index: number) {
    setItemTitles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleCreate() {
    if (!name.trim() || !deadline || selectedUsers.length === 0) return;
    const titles = itemTitles.filter((t) => t.trim());
    if (titles.length === 0) return;
    setCreating(true);
    try {
      await createChallenge({
        session: sess(), name: name.trim(), type,
        deadline: new Date(deadline).toISOString(),
        participantIds: selectedUsers.map((u) => u.id),
        itemTitles: titles,
      });
      navigate({ to: "/challenges" });
    } catch (e) {
      alert("Failed to create challenge");
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-soft-cream">
      <nav className="bg-deep-teal text-white px-4 py-3 flex items-center justify-between">
        <a href="/challenges" className="flex items-center gap-2">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
          <span className="font-heading font-bold text-lg">Back</span>
        </a>
        <span className="font-heading font-semibold text-sm text-white/70">Step {step} of 3</span>
      </nav>

      <div className="max-w-lg mx-auto px-4 pt-6 pb-24">
        {/* Progress bar */}
        <div className="h-1.5 bg-charcoal/5 rounded-full overflow-hidden mb-6">
          <div className="h-full bg-deep-cosmic-purple rounded-full transition-all" style={{ width: `${(step / 3) * 100}%` }} />
        </div>

        {/* Step 1: Choose Type */}
        {step === 1 && (
          <>
            <h1 className="font-heading font-bold text-2xl text-deep-teal mb-2">Start a Challenge</h1>
            <p className="text-sm font-body text-charcoal/60 mb-6">Choose your challenge type</p>

            <div className="space-y-3">
              {CHALLENGE_TYPES.map((t) => (
                <button key={t.value} onClick={() => setType(t.value)}
                  className={`w-full text-left bg-white rounded-xl p-4 border-2 transition-all ${
                    type === t.value ? "border-deep-cosmic-purple shadow-md" : "border-black/5 hover:border-charcoal/20 shadow-sm"
                  }`}>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{t.emoji}</span>
                    <div className="flex-1">
                      <h3 className="font-heading font-semibold text-base text-charcoal">{t.label}</h3>
                      <p className="text-xs font-body text-charcoal/60 mt-0.5">{t.desc}</p>
                    </div>
                    {type === t.value && (
                      <div className="w-6 h-6 rounded-full bg-deep-cosmic-purple flex items-center justify-center">
                        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                        </svg>
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>

            <button onClick={() => setStep(2)} disabled={!type}
              className="w-full mt-6 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-base disabled:opacity-50 disabled:cursor-not-allowed">
              Next →
            </button>
          </>
        )}

        {/* Step 2: Pick Friends & Items */}
        {step === 2 && (
          <>
            <h1 className="font-heading font-bold text-2xl text-deep-teal mb-2">Pick Friends & Items</h1>

            {/* Selected friends chips */}
            {selectedUsers.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {selectedUsers.map((u) => (
                  <span key={u.id} className="inline-flex items-center gap-1 bg-deep-cosmic-purple/10 text-deep-cosmic-purple text-xs font-heading font-semibold px-2.5 py-1 rounded-full">
                    {u.name || u.email}
                    <button onClick={() => toggleUser(u)} className="ml-0.5 hover:text-deep-cosmic-purple/80">✕</button>
                  </span>
                ))}
              </div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4">
              <h3 className="font-heading font-semibold text-sm text-deep-teal mb-3">Who do you want to challenge?</h3>
              <input type="text" placeholder="Search friends..." value={search} onChange={(e) => setSearch(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple text-sm mb-3" />

              <div className="max-h-48 overflow-y-auto space-y-1">
                {allUsers.length === 0 && (
                  <p className="text-xs font-body text-charcoal/50 text-center py-4">No other users found. Share the app with friends!</p>
                )}
                {allUsers.map((u) => (
                  <button key={u.id} onClick={() => toggleUser(u)}
                    className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-all ${
                      selectedUsers.find((su) => su.id === u.id) ? "bg-deep-cosmic-purple/5" : "hover:bg-charcoal/5"
                    }`}>
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-deep-cosmic-purple to-deep-teal flex items-center justify-center text-white font-heading font-bold text-xs">
                      {(u.name || u.email)[0].toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-heading font-medium text-charcoal">{u.name}</p>
                      <p className="text-xs font-body text-charcoal/50">{u.email}</p>
                    </div>
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                      selectedUsers.find((su) => su.id === u.id) ? "bg-deep-cosmic-purple border-deep-cosmic-purple" : "border-charcoal/30"
                    }`}>
                      {selectedUsers.find((su) => su.id === u.id) && (
                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                        </svg>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4">
              <h3 className="font-heading font-semibold text-sm text-deep-teal mb-3">What are you competing on?</h3>
              <p className="text-xs font-body text-charcoal/50 mb-3">Add items for the challenge. Each person will try to complete these.</p>
              <div className="space-y-2">
                {itemTitles.map((title, i) => (
                  <div key={i} className="flex gap-2">
                    <input type="text" placeholder={`Item ${i + 1}`} value={title} onChange={(e) => updateItem(i, e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-deep-cosmic-purple/50 text-sm" />
                    {itemTitles.length > 1 && (
                      <button onClick={() => removeItem(i)} className="text-xs text-red-400 hover:text-red-600 px-2">✕</button>
                    )}
                  </div>
                ))}
              </div>
              <button onClick={addItemField} className="mt-2 text-sm font-heading font-semibold text-deep-cosmic-purple hover:text-deep-cosmic-purple/80">
                + Add another item
              </button>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setStep(1)} className="flex-1 border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-3 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">← Back</button>
              <button onClick={() => setStep(3)} disabled={selectedUsers.length === 0 || itemTitles.filter(t => t.trim()).length === 0}
                className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                Next →
              </button>
            </div>
          </>
        )}

        {/* Step 3: Set Rules & Deadline */}
        {step === 3 && (
          <>
            <h1 className="font-heading font-bold text-2xl text-deep-teal mb-2">Set Rules & Deadline</h1>
            <p className="text-sm font-body text-charcoal/60 mb-6">Final details for your challenge</p>

            <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4 space-y-4">
              <div>
                <label className="text-xs font-heading font-semibold text-charcoal/60 mb-1 block">Challenge Name</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
              </div>

              <div>
                <label className="text-xs font-heading font-semibold text-charcoal/60 mb-1 block">Deadline</label>
                <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)}
                  min={new Date(Date.now() + 3 * 86400000).toISOString().split("T")[0]}
                  max={new Date(Date.now() + 90 * 86400000).toISOString().split("T")[0]}
                  className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                <p className="text-xs font-body text-charcoal/40 mt-1">Min 3 days · Max 90 days</p>
              </div>
            </div>

            {/* Summary Card */}
            <div className="bg-gradient-to-br from-vibrant-pink/5 to-deep-teal/5 border border-vibrant-pink/20 rounded-xl p-4 mb-6">
              <h3 className="font-heading font-semibold text-sm text-vibrant-pink mb-3">Challenge Summary</h3>
              <div className="grid grid-cols-2 gap-3 text-sm font-body">
                <div><span className="text-charcoal/50">Type:</span> <span className="font-heading font-semibold text-charcoal">{CHALLENGE_TYPES.find(t => t.value === type)?.emoji} {CHALLENGE_TYPES.find(t => t.value === type)?.label}</span></div>
                <div><span className="text-charcoal/50">Friends:</span> <span className="font-heading font-semibold text-charcoal">{selectedUsers.length}</span></div>
                <div><span className="text-charcoal/50">Items:</span> <span className="font-heading font-semibold text-charcoal">{itemTitles.filter(t => t.trim()).length}</span></div>
                <div><span className="text-charcoal/50">Deadline:</span> <span className="font-heading font-semibold text-charcoal">{deadline ? new Date(deadline).toLocaleDateString() : "Not set"}</span></div>
              </div>
              {selectedUsers.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {selectedUsers.map((u) => (
                    <span key={u.id} className="inline-flex items-center gap-1 bg-deep-teal/10 text-deep-teal text-xs px-2 py-0.5 rounded-full">
                      {(u.name || u.email).split(" ")[0]}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button onClick={() => setStep(2)} className="flex-1 border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-3 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">← Back</button>
              <button onClick={handleCreate} disabled={creating || !name.trim() || !deadline}
                className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                {creating ? "Creating..." : "🚀 Launch Challenge!"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
