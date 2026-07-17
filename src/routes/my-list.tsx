import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState, useEffect, type FormEvent } from "react";
import type { BucketItem, BucketItemInput, User } from "~/lib/types";

// ── Server Functions ──────────────────────────────────────────────────

const getMyItems = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    const { getUserFromSession, getBucketItems } = await import("~/lib/auth");
    const user = await getUserFromSession(ctx.session);
    if (!user) return null;
    return getBucketItems(user.id);
  },
);

const getFriendData = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    const { getUserFromSession, getFeedPosts, getFollowing, getBucketItems, getUserById } = await import("~/lib/auth");
    const user = await getUserFromSession(ctx.session);
    if (!user) return { friends: [], activity: [] };
    const following = getFollowing(user.id);
    const friends: { id: string; name: string; email: string; itemCount: number; completedCount: number }[] = [];
    for (const fid of following) {
      const u = getUserById(fid);
      if (u) {
        const items = getBucketItems(fid);
        friends.push({
          id: u.id,
          name: u.name,
          email: u.email,
          itemCount: items.length,
          completedCount: items.filter((i) => i.completed).length,
        });
      }
    }
    const posts = getFeedPosts(user.id);
    return { friends, activity: posts.slice(0, 10) };
  },
);

const addItem = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; input: BucketItemInput }) => {
    const { getUserFromSession, createBucketItem } = await import("~/lib/auth");
    const user = await getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return createBucketItem(user.id, ctx.input);
  },
);

const toggleComplete = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; id: string; completed: boolean; photo?: string; caption?: string }) => {
    const { getUserFromSession, completeBucketItem, uncompleteBucketItem } = await import("~/lib/auth");
    const user = await getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    if (ctx.completed) {
      return completeBucketItem(ctx.id, user.id, ctx.photo || "", ctx.caption || "");
    }
    return uncompleteBucketItem(ctx.id, user.id);
  },
);

const editItem = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; id: string; input: Partial<BucketItemInput> }) => {
    const { getUserFromSession, updateBucketItem } = await import("~/lib/auth");
    const user = await getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return updateBucketItem(ctx.id, user.id, ctx.input);
  },
);

const removeItem = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; id: string }) => {
    const { getUserFromSession, deleteBucketItem } = await import("~/lib/auth");
    const user = await getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    deleteBucketItem(ctx.id, user.id);
    return { ok: true };
  },
);

const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    if (!ctx.session) return null;
    const { getUserFromSession } = await import("~/lib/auth");
    return getUserFromSession(ctx.session);
  },
);

const CATEGORIES = [
  { value: "trip", label: "Trip", emoji: "✈️" },
  { value: "event", label: "Event", emoji: "🎉" },
  { value: "experience", label: "Experience", emoji: "🌟" },
  { value: "goal", label: "Goal", emoji: "🎯" },
];

function categoryEmoji(cat: string): string {
  return CATEGORIES.find((c) => c.value === cat)?.emoji || "📌";
}

// ── Route ──────────────────────────────────────────────────────────────

export const Route = createFileRoute("/my-list")({
  component: MyListPage,
});

function MyListPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<BucketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [form, setForm] = useState<BucketItemInput>({
    title: "", description: "", category: "experience", target_date: "", location: "", image_url: "",
  });
  const [completionPhoto, setCompletionPhoto] = useState("");
  const [completionCaption, setCompletionCaption] = useState("");
  const [tab, setTab] = useState<"list" | "friends" | "trending">("list");
  const [friends, setFriends] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    getCurrentUser({ session }).then((u) => {
      if (!u) { localStorage.removeItem("ticked_session"); navigate({ to: "/login" }); return; }
      setUser(u);
      getMyItems({ session }).then((items) => {
        if (items) setItems(items);
        setLoading(false);
      });
      loadFriendData(session);
    });
  }, []);

  async function loadFriendData(session: string) {
    const data = await getFriendData({ session });
    if (data) { setFriends(data.friends); setActivity(data.activity); }
  }

  function session() { return localStorage.getItem("ticked_session") || ""; }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const item = await addItem({ session: session(), input: form });
      setItems((prev) => [item, ...prev]);
      setShowForm(false);
      setForm({ title: "", description: "", category: "experience", target_date: "", location: "", image_url: "" });
    } catch { alert("Failed to add item"); }
  }

  async function handleEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    try {
      const updated = await editItem({ session: session(), id: editingId, input: form });
      setItems((prev) => prev.map((i) => (i.id === editingId ? updated : i)));
      setEditingId(null);
      setShowForm(false);
    } catch { alert("Failed to update item"); }
  }

  async function handleToggleComplete(item: BucketItem) {
    if (!item.completed) {
      setCompletingId(item.id);
      setCompletionPhoto("");
      setCompletionCaption("");
    } else {
      try {
        const updated = await toggleComplete({ session: session(), id: item.id, completed: false });
        setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      } catch { alert("Failed to uncomplete"); }
    }
  }

  async function handleConfirmComplete() {
    if (!completingId) return;
    try {
      const updated = await toggleComplete({
        session: session(), id: completingId, completed: true,
        photo: completionPhoto, caption: completionCaption,
      });
      setItems((prev) => prev.map((i) => (i.id === completingId ? updated : i)));
      setCompletingId(null);
      setCompletionPhoto("");
      setCompletionCaption("");
    } catch { alert("Failed to complete"); }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this item?")) return;
    try {
      await removeItem({ session: session(), id });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch { alert("Failed to delete"); }
  }

  function openEdit(item: BucketItem) {
    setForm({
      title: item.title, description: item.description, category: item.category,
      target_date: item.target_date || "", location: item.location, image_url: item.image_url,
    });
    setEditingId(item.id);
    setShowForm(true);
  }

  const incomplete = items.filter((i) => !i.completed);
  const complete = items.filter((i) => i.completed);

  function timeAgo(date: string) {
    const sec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (sec < 60) return "just now";
    if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
    return `${Math.floor(sec / 86400)}d ago`;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-soft-cream flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-deep-cosmic-purple border-t-transparent rounded-full" />
      </div>
    );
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
          <a href="/challenges" className="text-sm font-body text-white/70 hover:text-white">Challenges</a>
          {user && <span className="text-sm font-body text-white/80">{user.name || user.email}</span>}
        </div>
      </nav>

      <div className="max-w-lg mx-auto px-4 pt-4">
        <div className="flex bg-white rounded-lg p-1 border border-charcoal/10 shadow-sm">
          <button onClick={() => setTab("list")} className={`flex-1 text-center py-2 px-4 rounded-md font-heading font-semibold text-sm transition-all ${tab === "list" ? "bg-deep-cosmic-purple text-white shadow-sm" : "text-charcoal/60 hover:text-charcoal/80"}`}>My List</button>
          <button onClick={() => setTab("friends")} className={`flex-1 text-center py-2 px-4 rounded-md font-heading font-semibold text-sm transition-all ${tab === "friends" ? "bg-deep-cosmic-purple text-white shadow-sm" : "text-charcoal/60 hover:text-charcoal/80"}`}>Friends</button>
          <button onClick={() => setTab("trending")} className={`flex-1 text-center py-2 px-4 rounded-md font-heading font-semibold text-sm transition-all ${tab === "trending" ? "bg-deep-cosmic-purple text-white shadow-sm" : "text-charcoal/60 hover:text-charcoal/80"}`}>Trending</button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pb-24">
        {/* ─── My List Tab ─── */}
        {tab === "list" && (
          <>
            {showForm && (
              <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4 mt-4">
                <h3 className="font-heading font-bold text-deep-teal mb-4">{editingId ? "Edit Item" : "Add New Item"}</h3>
                <form onSubmit={editingId ? handleEdit : handleCreate} className="space-y-3">
                  <input type="text" placeholder="Title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                  <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple min-h-[80px]" rows={3} />
                  <div className="flex gap-2">
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="flex-1 w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple">
                      {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
                    </select>
                    <input type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} className="w-[140px] px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                  </div>
                  <input type="text" placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                  <input type="url" placeholder="Image URL" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                  <div className="flex gap-2 pt-2">
                    <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="flex-1 border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-2.5 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">Cancel</button>
                    <button type="submit" className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-2.5 rounded-lg shadow-[0_4px_14px_rgba(98,0,238,0.35)] hover:brightness-110 transition-all text-sm">{editingId ? "Save Changes" : "Add to List"}</button>
                  </div>
                </form>
              </div>
            )}

            {completingId && (
              <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4">
                <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 w-full max-w-md">
                  <h3 className="font-heading font-bold text-deep-teal mb-4">🎉 Complete This Item!</h3>
                  <div className="space-y-3">
                    <input type="url" placeholder="Photo URL (optional)" value={completionPhoto} onChange={(e) => setCompletionPhoto(e.target.value)} className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                    <textarea placeholder="Write a caption..." value={completionCaption} onChange={(e) => setCompletionCaption(e.target.value)} className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple min-h-[80px]" rows={3} />
                    <div className="flex gap-2 pt-2">
                      <button onClick={() => setCompletingId(null)} className="flex-1 border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-2.5 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">Cancel</button>
                      <button onClick={handleConfirmComplete} className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-2.5 rounded-lg shadow-[0_4px_14px_rgba(98,0,238,0.35)] hover:brightness-110 transition-all text-sm">✅ Done!</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {incomplete.length === 0 && complete.length === 0 && !showForm && (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
                <div className="w-20 h-20 rounded-full bg-deep-cosmic-purple/10 flex items-center justify-center mb-4"><span className="text-3xl">📋</span></div>
                <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">Your list is empty</h3>
                <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Time to add some adventures! Tap the + button below to get started.</p>
              </div>
            )}

            <div className="flex items-center justify-between mb-3 mt-4">
              <p className="text-sm font-body text-charcoal/60">{incomplete.length} remaining · {complete.length} completed</p>
            </div>

            {[...incomplete, ...complete].map((item) => (
              <div key={item.id} className={`bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-3 ${item.completed ? "opacity-80" : ""}`}>
                <div className="flex gap-3">
                  <button onClick={() => handleToggleComplete(item)}
                    className={`w-6 h-6 mt-1 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${item.completed ? "bg-emerald border-emerald text-white" : "border-charcoal/30 hover:border-deep-cosmic-purple"}`}>
                    {item.completed && <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-body text-charcoal/40">{categoryEmoji(item.category)} {item.category}</span>
                        <h3 className={`font-heading font-semibold text-base ${item.completed ? "line-through text-charcoal/50" : "text-charcoal"}`}>{item.title}</h3>
                      </div>
                      <div className="flex gap-1 flex-shrink-0">
                        <button onClick={() => openEdit(item)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-soft-cream text-xs text-charcoal/40 hover:text-deep-cosmic-purple">✏️</button>
                        <button onClick={() => handleDelete(item.id)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-soft-cream text-xs text-charcoal/40 hover:text-red-500">🗑️</button>
                      </div>
                    </div>
                    {item.description && <p className="text-sm font-body text-charcoal/60 mt-1 line-clamp-2">{item.description}</p>}
                    <div className="flex items-center gap-3 mt-2 text-xs font-body text-charcoal/50">
                      {item.location && <span>📍 {item.location}</span>}
                      {item.target_date && <span>📅 {item.target_date}</span>}
                    </div>
                    {item.completed && item.completion_caption && (
                      <div className="mt-2 p-2 bg-emerald/5 rounded-lg border border-emerald/10">
                        <p className="text-xs font-body text-emerald/80">✅ "{item.completion_caption}"</p>
                        {item.completed_at && <p className="text-xs font-body text-charcoal/40 mt-1">Completed {new Date(item.completed_at).toLocaleDateString()}</p>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {!showForm && (
              <button onClick={() => { setShowForm(true); setEditingId(null); setForm({ title: "", description: "", category: "experience", target_date: "", location: "", image_url: "" }); }}
                className="w-14 h-14 bg-deep-cosmic-purple text-white rounded-full shadow-lg flex items-center justify-center hover:brightness-110 active:scale-90 transition-all fixed bottom-6 right-6 z-40">
                <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
              </button>
            )}
          </>
        )}

        {/* ─── Friends Tab ─── */}
        {tab === "friends" && (
          <div className="pt-4">
            {friends.length === 0 && activity.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
                <div className="w-20 h-20 rounded-full bg-vibrant-pink/10 flex items-center justify-center mb-4"><span className="text-3xl">👥</span></div>
                <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">No friends yet</h3>
                <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Follow friends from the social feed to see their bucket list activity here.</p>
                <a href="/social" className="mt-6 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Go to Feed</a>
              </div>
            ) : (
              <>
                {/* Friend profiles */}
                {friends.length > 0 && (
                  <div className="mb-6">
                    <h3 className="font-heading font-bold text-sm text-deep-teal mb-3">Following</h3>
                    <div className="space-y-2">
                      {friends.map((f) => (
                        <div key={f.id} className="bg-white rounded-xl shadow-sm border border-black/5 p-3 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-deep-cosmic-purple to-deep-teal flex items-center justify-center text-white font-heading font-bold text-sm">
                            {f.name[0].toUpperCase()}
                          </div>
                          <div className="flex-1">
                            <p className="font-heading font-semibold text-sm text-charcoal">{f.name}</p>
                            <p className="text-xs font-body text-charcoal/50">{f.itemCount} items · {f.completedCount} completed</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Activity */}
                {activity.length > 0 && (
                  <div>
                    <h3 className="font-heading font-bold text-sm text-deep-teal mb-3">Recent Activity</h3>
                    <div className="space-y-2">
                      {activity.map((post: any) => (
                        <div key={post.id} className="bg-white rounded-xl shadow-sm border border-black/5 p-3">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-deep-cosmic-purple to-deep-teal flex items-center justify-center text-white font-bold text-[10px]">
                              {(post.user_name || "U")[0].toUpperCase()}
                            </div>
                            <span className="text-xs font-heading font-semibold text-charcoal">{post.user_name}</span>
                            <span className="text-xs font-body text-charcoal/40">{timeAgo(post.created_at)}</span>
                          </div>
                          <p className="text-xs font-body text-charcoal/70 ml-8">
                            {post.type === "achievement" ? `🎉 Completed "${post.item_title || post.caption}"` :
                             post.type === "planning" ? `📋 Added "${post.item_title || post.caption}"` :
                             post.type === "friend_joined" ? `👋 Joined Ticked!` : `🏆 Challenge update`}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ─── Trending Tab ─── */}
        {tab === "trending" && (
          <div className="pt-4">
            <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
              <div className="w-20 h-20 rounded-full bg-sunburst-yellow/10 flex items-center justify-center mb-4"><span className="text-3xl">🔥</span></div>
              <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">Trending coming soon</h3>
              <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">See what experiences everyone is adding and completing. Check back soon!</p>
              <a href="/explore" className="mt-6 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Discover Experiences</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
