import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState, useEffect } from "react";
import type { Experience, User } from "~/lib/types";

const getExperiences = createServerFn({ method: "GET" }).handler(
  async (ctx: { category?: string; search?: string }) => {
    const { getExperiences: getExp } = await import("~/lib/auth");
    return getExp(ctx.category, ctx.search);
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
  { value: "all", label: "All", emoji: "🌟" },
  { value: "trip", label: "Trips", emoji: "✈️" },
  { value: "event", label: "Events", emoji: "🎉" },
  { value: "experience", label: "Experiences", emoji: "⚡" },
  { value: "goal", label: "Goals", emoji: "🎯" },
];

export const Route = createFileRoute("/explore")({
  component: ExplorePage,
});

function ExplorePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Experience[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (session) getCurrentUser({ session }).then((u) => setUser(u));
    loadExperiences();
  }, []);

  async function loadExperiences(cat?: string, q?: string) {
    setLoading(true);
    try {
      const exps = await getExperiences({ category: cat || category, search: q || search });
      setItems(exps);
    } catch {}
    setLoading(false);
  }

  function handleSearch(val: string) {
    setSearch(val);
    loadExperiences(category, val);
  }

  function handleCategory(val: string) {
    setCategory(val);
    loadExperiences(val, search);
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
          {user ? (
            <>
              <a href="/my-list" className="text-sm font-body text-white/70 hover:text-white">My List</a>
              <span className="text-sm font-body text-white/80">{user.name || user.email}</span>
            </>
          ) : (
            <a href="/login" className="text-sm font-body text-white/70 hover:text-white">Sign in</a>
          )}
        </div>
      </nav>

      <div className="max-w-lg mx-auto px-4 pt-4">
        <input type="text" placeholder="🔍 Search experiences..." value={search}
          onChange={(e) => handleSearch(e.target.value)}
          className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
      </div>

      <div className="max-w-lg mx-auto px-4 pt-3 pb-2 flex gap-2 overflow-x-auto">
        {CATEGORIES.map((c) => (
          <button key={c.value} onClick={() => handleCategory(c.value)}
            className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-body font-medium transition-all ${
              category === c.value ? "bg-deep-cosmic-purple text-white shadow-sm" : "bg-white text-charcoal/60 border border-charcoal/10 hover:border-deep-cosmic-purple/30"
            }`}>
            {c.emoji} {c.label}
          </button>
        ))}
      </div>

      <div className="max-w-lg mx-auto px-4 pb-24">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin w-8 h-8 border-2 border-deep-cosmic-purple border-t-transparent rounded-full" />
          </div>
        ) : (
          <div className="grid gap-4">
            {items.map((exp) => (
              <a key={exp.id} href={`/experience/${exp.id}`}
                className="bg-white rounded-xl shadow-sm border border-black/5 overflow-hidden hover:shadow-md transition-all active:scale-[0.99]">
                <div className="h-40 bg-charcoal/5 overflow-hidden">
                  <img src={exp.image_url} alt={exp.title} className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-body text-charcoal/40 uppercase tracking-wide">{exp.category}</span>
                      <h3 className="font-heading font-semibold text-charcoal mt-0.5">{exp.title}</h3>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className="font-heading font-bold text-deep-cosmic-purple text-lg">${exp.price}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mt-2 text-xs font-body text-charcoal/50">
                    <span>⭐ {exp.rating} ({exp.review_count.toLocaleString()})</span>
                    <span>📍 {exp.location}</span>
                    <span>⏱ {exp.duration}</span>
                  </div>
                  <p className="text-sm font-body text-charcoal/60 mt-2 line-clamp-2">{exp.description}</p>
                </div>
              </a>
            ))}
            {items.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
                <div className="w-20 h-20 rounded-full bg-deep-cosmic-purple/10 flex items-center justify-center mb-4"><span className="text-3xl">🔍</span></div>
                <h3 className="text-2xl font-heading font-bold text-charcoal mt-6">No experiences found</h3>
                <p className="text-base font-body text-charcoal/60 mt-2 max-w-xs">Try adjusting your search or filters.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}