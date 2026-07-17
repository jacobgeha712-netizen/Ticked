import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState, useEffect, type FormEvent } from "react";
import type { Experience, User } from "~/lib/types";

const getExperience = createServerFn({ method: "GET" }).handler(
  async (ctx: { id: string }) => {
    const { getExperience: getExp } = await import("~/lib/auth");
    return getExp(ctx.id);
  },
);

const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (ctx: { session: string }) => {
    if (!ctx.session) return null;
    const { getUserFromSession } = await import("~/lib/auth");
    return getUserFromSession(ctx.session);
  },
);

const createBooking = createServerFn({ method: "POST" }).handler(
  async (ctx: { session: string; experience_id: string; date: string; participants: number; total: number }) => {
    const { getUserFromSession, createBooking: makeBooking } = await import("~/lib/auth");
    const user = getUserFromSession(ctx.session);
    if (!user) throw new Error("Not authenticated");
    return makeBooking(user.id, ctx.experience_id, ctx.date, ctx.participants, ctx.total);
  },
);

export const Route = createFileRoute("/experience/")({
  component: ExperienceDetailPage,
});

function ExperienceDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [exp, setExp] = useState<Experience | null>(null);
  const [loading, setLoading] = useState(true);
  const [showBooking, setShowBooking] = useState(false);
  const [date, setDate] = useState("");
  const [participants, setParticipants] = useState(1);
  const [bookingConfirm, setBookingConfirm] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("ticked_session");
    if (session) getCurrentUser({ session }).then((u) => setUser(u));
    getExperience({ id }).then((e) => {
      setExp(e);
      setLoading(false);
    });
  }, [id]);

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    const session = localStorage.getItem("ticked_session");
    if (!session) { navigate({ to: "/login" }); return; }
    try {
      const total = (exp?.price || 0) * participants;
      await createBooking({ session, experience_id: id, date, participants, total });
      setShowBooking(false);
      setBookingConfirm(true);
    } catch { alert("Booking failed. Please try again."); }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-soft-cream flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-deep-cosmic-purple border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!exp) {
    return (
      <div className="min-h-screen bg-soft-cream flex items-center justify-center px-4">
        <div className="text-center">
          <h1 className="text-6xl font-bold text-deep-teal">404</h1>
          <p className="mt-4 text-lg text-charcoal/60">Experience not found</p>
          <a href="/explore" className="mt-6 inline-block bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all">Browse experiences</a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-soft-cream">
      <nav className="bg-deep-teal text-white px-4 py-3 flex items-center justify-between">
        <a href="/explore" className="flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
          <span className="font-heading font-bold text-lg">Back</span>
        </a>
        <div className="flex items-center gap-3">
          {user && <a href="/my-list" className="text-sm font-body text-white/70 hover:text-white">My List</a>}
        </div>
      </nav>

      <div className="max-w-lg mx-auto">
        <div className="h-56 bg-charcoal/5 overflow-hidden">
          <img src={exp.image_url} alt={exp.title} className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        </div>

        <div className="px-4 py-4">
          <span className="text-xs font-body text-charcoal/40 uppercase tracking-wide">{exp.category}</span>
          <h1 className="font-heading font-bold text-2xl text-charcoal mt-1">{exp.title}</h1>
          <div className="flex items-center gap-4 mt-2 text-sm font-body text-charcoal/60">
            <span>⭐ {exp.rating} ({exp.review_count.toLocaleString()} reviews)</span>
            <span>📍 {exp.location}</span>
          </div>
          <div className="flex items-center gap-4 mt-1 text-sm font-body text-charcoal/60">
            <span>⏱ {exp.duration}</span>
            <span className="font-heading font-bold text-xl text-deep-cosmic-purple">${exp.price}</span>
          </div>
        </div>

        <div className="px-4 pb-4">
          <h2 className="font-heading font-semibold text-lg text-deep-teal mb-2">About this experience</h2>
          <p className="text-sm font-body text-charcoal/70 leading-relaxed">{exp.description}</p>
        </div>

        <div className="px-4 pb-4">
          <h2 className="font-heading font-semibold text-lg text-deep-teal mb-2">Highlights</h2>
          <ul className="space-y-1.5">
            {exp.highlights.split("\n").map((h, i) => (
              <li key={i} className="flex items-start gap-2 text-sm font-body text-charcoal/70">
                <span className="text-deep-cosmic-purple mt-0.5">✦</span> {h}
              </li>
            ))}
          </ul>
        </div>

        <div className="px-4 pb-4">
          <h2 className="font-heading font-semibold text-lg text-deep-teal mb-2">What's included</h2>
          <ul className="space-y-1.5">
            {exp.included.split("\n").map((inc, i) => (
              <li key={i} className="flex items-start gap-2 text-sm font-body text-charcoal/70">
                <span className="text-emerald mt-0.5">✓</span> {inc}
              </li>
            ))}
          </ul>
        </div>

        <div className="px-4 pb-8">
          {bookingConfirm ? (
            <div className="bg-emerald/5 rounded-xl border border-emerald/20 p-6 text-center">
              <span className="text-4xl">🎉</span>
              <h3 className="font-heading font-bold text-lg text-emerald mt-3">Booking Confirmed!</h3>
              <p className="text-sm font-body text-charcoal/60 mt-2">Your experience has been booked. Check your email for details.</p>
              <div className="flex gap-3 mt-4 justify-center">
                <a href="/my-list" className="btn-secondary text-sm py-2.5 px-5">Add to My List</a>
                <a href="/explore" className="btn-primary text-sm py-2.5 px-5">Browse More</a>
              </div>
            </div>
          ) : showBooking ? (
            <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4">
              <h3 className="font-heading font-bold text-deep-teal mb-4">Book: {exp.title}</h3>
              <form onSubmit={handleBook} className="space-y-4">
                <div>
                  <label className="block text-sm font-body font-medium text-charcoal/70 mb-1.5">Select Date</label>
                  <input type="date" required value={date} onChange={(e) => setDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                </div>
                <div>
                  <label className="block text-sm font-body font-medium text-charcoal/70 mb-1.5">Participants</label>
                  <input type="number" min={1} max={10} value={participants}
                    onChange={(e) => setParticipants(Number(e.target.value))}
                    className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-deep-cosmic-purple/50 focus:border-deep-cosmic-purple" />
                </div>
                <div className="py-3 border-t border-gray-100">
                  <div className="flex justify-between text-sm font-body text-charcoal/70">
                    <span>{exp.title} × {participants}</span>
                    <span>${(exp.price * participants).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between font-heading font-bold text-lg mt-2">
                    <span>Total</span>
                    <span className="text-deep-cosmic-purple">${(exp.price * participants).toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowBooking(false)}
                    className="flex-1 border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-3 rounded-lg hover:bg-deep-teal hover:text-white transition-all text-sm">Cancel</button>
                  <button type="submit"
                    className="flex-1 bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3 rounded-lg shadow-button hover:brightness-110 transition-all text-sm">Confirm & Pay</button>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <button onClick={() => {
                if (!user) { navigate({ to: "/login" }); return; }
                setShowBooking(true);
              }} className="w-full bg-deep-cosmic-purple text-white font-heading font-semibold px-6 py-3.5 rounded-lg shadow-button hover:brightness-110 active:scale-[0.98] transition-all">
                Book Now — ${exp.price}
              </button>
              <a href="/my-list"
                className="w-full text-center border-2 border-deep-teal text-deep-teal font-heading font-semibold px-6 py-3 rounded-lg hover:bg-deep-teal hover:text-white active:scale-[0.98] transition-all">
                Add to My List
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}