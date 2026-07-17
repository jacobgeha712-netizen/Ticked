import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState, useEffect, type FormEvent } from "react";
import type { User } from "~/lib/types";

const getFeed = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    const { getUserFromSession, getFeedPosts, getFollowers, getFollowing } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) return null;
    const posts = getFeedPosts(user.id);
    const followers = getFollowers(user.id);
    const following = getFollowing(user.id);
    return { posts, followers, following };
  },
);

const toggleReact = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; postId: string }) => {
    const { getUserFromSession, toggleReaction } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return toggleReaction(ctx.postId, user.id);
  },
);

const postComment = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; postId: string; body: string }) => {
    const { getUserFromSession, addComment } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return addComment(ctx.postId, user.id, ctx.body);
  },
);

const getComments = createServerFn({ method: "GET" }).handler(
  async (ctx: { postId: string }) => {
    const { getComments: getCom } = await import("~/lib/auth");
    return getCom(ctx.postId);
  },
);

const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    if (!ctx.session) return null;
    const { getUserFromSession } = await import("~/lib/auth");
    return getUserFromSession(ctx.session);
  },
);

export const Route = createFileRoute("/social")({
  component: SocialPage,
});

function SocialPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [followers, setFollowers] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentPosts, setCommentPosts] = useState<Record<string, any[]>>({});

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    getCurrentUser({ session }).then((u) => {
      if (!u) { localStorage.removeItem("ticked_session"); navigate({ to: "/login" }); return; }
      setUser(u);
      getFeed({ session }).then((data) => {
        if (data) { setPosts(data.posts); setFollowers(data.followers); setFollowing(data.following); }
        setLoading(false);
      });
    });
  }, []);

  function sess() { return localStorage.getItem("ticked_session") || ""; }

  async function handleReact(postId: string) {
    const reacted = await toggleReact({ session: sess(), postId });
    setPosts((prev) => prev.map((p) => p.id === postId ? { ...p, user_reacted: reacted, reaction_count: p.reaction_count + (reacted ? 1 : -1) } : p));
  }

  async function handleComment(postId: string) {
    const body = commentInputs[postId]?.trim();
    if (!body) return;
    const comment = await postComment({ session: sess(), postId, body });
    setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
    setCommentPosts((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), comment] }));
  }

  async function toggleComments(postId: string) {
    if (commentPosts[postId]) { setCommentPosts((prev) => { const n = { ...prev }; delete n[postId]; return n; }); return; }
    const comments = await getComments({ postId });
    setCommentPosts((prev) => ({ ...prev, [postId]: comments }));
  }

  function timeAgo(date: string) {
    const sec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (sec < 60) return "just now";
    if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
    return `${Math.floor(sec / 86400)}d ago`;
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
          <a href="/explore" className="text-sm font-body text-white/70 hover:text-white">Explore</a>
          <a href="/challenges" className="text-sm font-body text-white/70 hover:text-white">Challenges</a>
          <a href="/my-list" className="text-sm font-body text-white/70 hover:text-white">My List</a>
        </div>
      </nav>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24">
        {/* Challenge prompt card */}
        <div className="bg-gradient-to-br from-vibrant-pink/5 to-deep-teal/5 border border-vibrant-pink/20 rounded-xl p-4 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-lg">🤝</span>
              <span className="font-heading font-semibold text-sm text-vibrant-pink ml-2">Challenge a friend</span>
            </div>
            <a href="/challenges/create" className="text-sm font-heading font-semibold text-vibrant-pink hover:underline">Start →</a>
          </div>
        </div>

        {/* No friends yet */}
        {posts.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
            <div className="w-20 h-20 rounded-full bg-deep-cosmic-purple/10 flex items-center justify-center mb-4"><span className="text-3xl">👥</span></div>
            <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">Your feed is empty</h3>
            <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Follow friends to see their adventures and completed bucket list items.</p>
            <a href="/explore" className="mt-6 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Discover Experiences</a>
          </div>
        )}

        {/* Feed posts */}
        {posts.map((post) => (
          <div key={post.id} className="bg-white rounded-xl shadow-sm border border-black/5 mb-4 overflow-hidden">
            {/* Post header */}
            <div className="p-4 pb-2 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-deep-cosmic-purple to-deep-teal flex items-center justify-center text-white font-heading font-bold text-sm">
                {(post.user_name || "U")[0].toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="font-heading font-semibold text-sm text-charcoal">{post.user_name}</p>
                <div className="flex items-center gap-2 text-xs font-body text-charcoal/50">
                  <span>{post.type === "achievement" ? "🎉 Completed" : post.type === "planning" ? "📋 Planning" : post.type === "friend_joined" ? "👋 Joined" : "🏆 Challenge"}</span>
                  <span>·</span>
                  <span>{timeAgo(post.created_at)}</span>
                </div>
              </div>
            </div>

            {/* Post content */}
            <div className="px-4 pb-2">
              {post.type === "achievement" && <p className="text-sm font-body text-charcoal/80">Ticked off <strong>"{post.item_title || post.caption}"</strong> 🎉</p>}
              {post.type === "planning" && <p className="text-sm font-body text-charcoal/80">Added <strong>"{post.item_title || post.caption}"</strong> to their list</p>}
              {post.type === "friend_joined" && <p className="text-sm font-body text-charcoal/80">Just joined Ticked! 🎉</p>}
              {post.caption && post.type !== "achievement" && post.type !== "planning" && <p className="text-sm font-body text-charcoal/80 mt-1">{post.caption}</p>}
            </div>

            {/* Post image */}
            {post.image_url && (
              <div className="h-48 bg-charcoal/5 overflow-hidden">
                <img src={post.image_url} alt="" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              </div>
            )}

            {/* Reactions bar */}
            <div className="px-4 py-2 flex items-center gap-4 border-t border-gray-100">
              <button onClick={() => handleReact(post.id)} className={`flex items-center gap-1 text-sm font-body transition-all ${post.user_reacted ? "text-deep-cosmic-purple" : "text-charcoal/50 hover:text-deep-cosmic-purple"}`}>
                <span>{post.user_reacted ? "❤️" : "🤍"}</span>
                <span>{post.reaction_count || 0}</span>
              </button>
              <button onClick={() => toggleComments(post.id)} className="flex items-center gap-1 text-sm font-body text-charcoal/50 hover:text-charcoal/80 transition-all">
                <span>💬</span>
                <span>{post.comment_count || 0}</span>
              </button>
              <button className="flex items-center gap-1 text-sm font-body text-charcoal/50 hover:text-charcoal/80 transition-all">
                <span>👏</span>
              </button>
            </div>

            {/* Comments */}
            {commentPosts[post.id] && (
              <div className="px-4 pb-3 border-t border-gray-100 bg-gray-50/50">
                {commentPosts[post.id].map((c: any) => (
                  <div key={c.id} className="flex items-start gap-2 py-2">
                    <div className="w-6 h-6 rounded-full bg-deep-teal/20 flex items-center justify-center text-[10px] font-bold text-deep-teal mt-0.5">
                      {(c.user_name || "U")[0].toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="text-xs font-heading font-semibold text-charcoal">{c.user_name}</p>
                      <p className="text-xs font-body text-charcoal/70">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Comment input */}
            <div className="px-4 pb-3 pt-1">
              <form onSubmit={(e) => { e.preventDefault(); handleComment(post.id); }} className="flex gap-2">
                <input type="text" placeholder="Write a comment..." value={commentInputs[post.id] || ""}
                  onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))}
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-deep-cosmic-purple/50" />
                <button type="submit" className="text-sm font-heading font-semibold text-deep-cosmic-purple hover:text-deep-cosmic-purple/80 px-2">Post</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}