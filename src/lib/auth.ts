/**
 * Server-only auth module for Ticked.
 * Uses Bun's built-in SQLite for user storage and bcryptjs for password hashing.
 * Session tokens are stored in the DB and transmitted via a request header.
 */
import { mkdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { User, BucketItem, BucketItemInput, AuthResult } from "~/lib/types";

const DB_PATH = `${import.meta.dir}/../../data/ticked.db`;
const SALT_ROUNDS = 10;
const SESSION_HEADER = "x-ticked-session";
const SESSION_MAX_AGE_DAYS = 30;

// ── Database ────────────────────────────────────────────────────────

let db: Database | null = null;

function getDb(): Database {
  if (!db) {
    // Ensure data directory exists
    const dir = DB_PATH.substring(0, DB_PATH.lastIndexOf("/"));
    try { mkdirSync(dir, { recursive: true }); } catch {}
    db = new Database(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA foreign_keys = ON");
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS bucket_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'experience' CHECK(category IN ('trip','event','experience','goal')),
      target_date TEXT,
      location TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      completed INTEGER NOT NULL DEFAULT 0,
      completion_photo TEXT NOT NULL DEFAULT '',
      completion_caption TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_bucket_items_user ON bucket_items(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_bucket_items_completed ON bucket_items(user_id, completed)`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS experiences (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'experience' CHECK(category IN ('trip','event','experience','goal')),
      price REAL NOT NULL DEFAULT 0,
      duration TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      image_url TEXT NOT NULL DEFAULT '',
      highlights TEXT NOT NULL DEFAULT '',
      included TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      experience_id TEXT NOT NULL REFERENCES experiences(id) ON DELETE CASCADE,
      booking_date TEXT NOT NULL,
      participants INTEGER NOT NULL DEFAULT 1,
      total_price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled','completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id)`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS follows (
      follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      followee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, followee_id)
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS feed_posts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('achievement','planning','challenge','friend_joined')),
      item_id TEXT,
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_feed_posts_user ON feed_posts(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_feed_posts_created ON feed_posts(created_at DESC)`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS reactions (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      emoji TEXT NOT NULL DEFAULT '❤️',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, user_id)
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id)`);
  // ── Challenges tables ──────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('race','coop','score')),
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','pending','completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS challenge_participants (
      id TEXT PRIMARY KEY,
      challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
      score INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(challenge_id, user_id)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_challenge_participants_challenge ON challenge_participants(challenge_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_challenge_participants_user ON challenge_participants(user_id)`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS challenge_items (
      id TEXT PRIMARY KEY,
      challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
      bucket_item_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_challenge_items_challenge ON challenge_items(challenge_id)`);
  // ── Waitlist table ──────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS waitlist_emails (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_waitlist_emails_created ON waitlist_emails(created_at)`);
  // Seed sample experiences if empty
  const count = db.prepare("SELECT COUNT(*) as c FROM experiences").get() as { c: number };
  if (count.c === 0) seedExperiences(db);
}

// ── User functions ──────────────────────────────────────────────────

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    created_at: String(row.created_at),
  };
}

export function createUser(
  email: string,
  password: string,
  name: string,
): AuthResult {
  const db = getDb();

  // Validate
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Valid email is required" };
  }
  if (!password || password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters" };
  }
  if (!name || name.trim().length === 0) {
    name = email.split("@")[0];
  }

  // Check existing
  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email);
  if (existing) {
    return { ok: false, error: "An account with this email already exists" };
  }

  const id = randomBytes(16).toString("hex");
  const password_hash = bcrypt.hashSync(password, SALT_ROUNDS);

  db.prepare(
    "INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)",
  ).run(id, email.toLowerCase().trim(), name.trim(), password_hash);

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  return { ok: true, user: rowToUser(user as Record<string, unknown>) };
}

export function authenticateUser(
  email: string,
  password: string,
): AuthResult {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.toLowerCase().trim()) as Record<string, unknown> | undefined;

  if (!row) {
    return { ok: false, error: "Invalid email or password" };
  }

  const valid = bcrypt.compareSync(password, String(row.password_hash));
  if (!valid) {
    return { ok: false, error: "Invalid email or password" };
  }

  return { ok: true, user: rowToUser(row) };
}

// ── Session functions ───────────────────────────────────────────────

export type Session = {
  id: string;
  user_id: string;
  expires_at: string;
};

export function createSession(userId: string): Session {
  const db = getDb();
  const id = randomBytes(24).toString("hex");

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_MAX_AGE_DAYS);

  db.prepare(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
  ).run(id, userId, expiresAt.toISOString());

  // Clean up old sessions for this user (keep latest 5)
  db.prepare(
    `DELETE FROM sessions WHERE user_id = ? AND id NOT IN (
      SELECT id FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 5
    )`,
  ).run(userId, userId);

  return {
    id,
    user_id: userId,
    expires_at: expiresAt.toISOString(),
  };
}

export function getSession(sessionId: string): Session | null {
  if (!sessionId) return null;
  const db = getDb();
  const row = db
    .prepare(
      "SELECT * FROM sessions WHERE id = ? AND expires_at > datetime('now')",
    )
    .get(sessionId) as Record<string, unknown> | undefined;

  if (!row) return null;
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    expires_at: String(row.expires_at),
  };
}

export function getUserFromSession(sessionId: string): User | null {
  const session = getSession(sessionId);
  if (!session) return null;
  return getUserById(session.user_id);
}

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return rowToUser(row);
}

export function deleteSession(sessionId: string) {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
}

export function deleteAllUserSessions(userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

// ── Session header helpers ──────────────────────────────────────────

export function getSessionFromRequest(request: Request): string | null {
  return request.headers.get(SESSION_HEADER);
}

export { SESSION_HEADER };

// ── Bucket Item CRUD ────────────────────────────────────────────────

function rowToBucketItem(row: Record<string, unknown>): BucketItem {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title),
    description: String(row.description),
    category: String(row.category) as BucketItem["category"],
    target_date: row.target_date ? String(row.target_date) : null,
    location: String(row.location),
    image_url: String(row.image_url),
    completed: Number(row.completed),
    completion_photo: String(row.completion_photo),
    completion_caption: String(row.completion_caption),
    completed_at: row.completed_at ? String(row.completed_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

// ── Bucket Item CRUD ────────────────────────────────────────────────

export function createBucketItem(userId: string, input: BucketItemInput): BucketItem {
  const db = getDb();
  const id = randomBytes(16).toString("hex");
  const category = input.category || "experience";
  if (!["trip", "event", "experience", "goal"].includes(category)) {
    throw new Error("Invalid category");
  }
  db.prepare(`
    INSERT INTO bucket_items (id, user_id, title, description, category, target_date, location, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, input.title, input.description || "", category, input.target_date || null, input.location || "", input.image_url || "");
  const row = db.prepare("SELECT * FROM bucket_items WHERE id = ?").get(id) as Record<string, unknown>;
  return rowToBucketItem(row);
}

export function getBucketItems(userId: string): BucketItem[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM bucket_items WHERE user_id = ? ORDER BY completed ASC, created_at DESC").all(userId) as Record<string, unknown>[];
  return rows.map(rowToBucketItem);
}

export function getBucketItem(id: string): BucketItem | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM bucket_items WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? rowToBucketItem(row) : null;
}

export function updateBucketItem(id: string, userId: string, input: Partial<BucketItemInput>): BucketItem {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM bucket_items WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) throw new Error("Item not found");
  const fields: string[] = [];
  const values: (string | null)[] = [];
  for (const [key, val] of Object.entries(input)) {
    if (val !== undefined) {
      fields.push(`${key} = ?`);
      values.push(val as string | null);
    }
  }
  fields.push("updated_at = datetime('now')");
  values.push(id);
  db.prepare(`UPDATE bucket_items SET ${fields.join(", ")} WHERE id = ?`).run(...values);
  const row = db.prepare("SELECT * FROM bucket_items WHERE id = ?").get(id) as Record<string, unknown>;
  return rowToBucketItem(row);
}

export function completeBucketItem(id: string, userId: string, photo: string, caption: string): BucketItem {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM bucket_items WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) throw new Error("Item not found");
  db.prepare(`
    UPDATE bucket_items SET completed = 1, completion_photo = ?, completion_caption = ?, completed_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(photo, caption, id);
  const row = db.prepare("SELECT * FROM bucket_items WHERE id = ?").get(id) as Record<string, unknown>;
  return rowToBucketItem(row);
}

export function uncompleteBucketItem(id: string, userId: string): BucketItem {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM bucket_items WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) throw new Error("Item not found");
  db.prepare(`
    UPDATE bucket_items SET completed = 0, completion_photo = '', completion_caption = '', completed_at = NULL, updated_at = datetime('now')
    WHERE id = ?
  `).run(id);
  const row = db.prepare("SELECT * FROM bucket_items WHERE id = ?").get(id) as Record<string, unknown>;
  return rowToBucketItem(row);
}

export function deleteBucketItem(id: string, userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM bucket_items WHERE id = ? AND user_id = ?").run(id, userId);
}

// ── Experience Types ─────────────────────────────────────────────────

export type Experience = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  duration: string;
  location: string;
  rating: number;
  review_count: number;
  image_url: string;
  highlights: string;
  included: string;
};

export type Booking = {
  id: string;
  user_id: string;
  experience_id: string;
  booking_date: string;
  participants: number;
  total_price: number;
  status: string;
  created_at: string;
};

function rowToExp(row: Record<string, unknown>): Experience {
  return {
    id: String(row.id), title: String(row.title), description: String(row.description),
    category: String(row.category), price: Number(row.price), duration: String(row.duration),
    location: String(row.location), rating: Number(row.rating), review_count: Number(row.review_count),
    image_url: String(row.image_url), highlights: String(row.highlights), included: String(row.included),
  };
}

// ── Seed Data ────────────────────────────────────────────────────────

function seedExperiences(db: Database) {
  const seed = [
    { title: "Skydive over Dubai", cat: "experience", price: 499, dur: "3 days", loc: "Dubai, UAE", rating: 4.8, reviews: 12400, img: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600", highlights: "Breathtaking views of Palm Jumeirah\nProfessional tandem instructor\nHD video recording included", included: "Professional instructor\nSafety equipment\nCertificate of completion\nHD video" },
    { title: "Hike Machu Picchu", cat: "trip", price: 1299, dur: "5 days", loc: "Cusco, Peru", rating: 4.9, reviews: 8700, img: "https://images.unsplash.com/photo-1587595431973-160d0d94add1?w=600", highlights: "Guided Inca Trail trek\nSunrise at Machu Picchu\nLocal cuisine experience", included: "All accommodation\nMeals during trek\nEntrance fees\nProfessional guide" },
    { title: "Northern Lights Adventure", cat: "trip", price: 2499, dur: "7 days", loc: "Tromsø, Norway", rating: 4.7, reviews: 5600, img: "https://images.unsplash.com/photo-1508138221679-760a23a2285b?w=600", highlights: "Chase the aurora borealis\nHusky sledding\nArctic Circle cruise", included: "Hotel accommodation\nAurora tours\nMeals\nThermal gear rental" },
    { title: "Learn to Surf in Bali", cat: "experience", price: 799, dur: "5 days", loc: "Bali, Indonesia", rating: 4.6, reviews: 3200, img: "https://images.unsplash.com/photo-1559825481-12a05cc00344?w=600", highlights: "Daily surf lessons\nYoga at sunrise\nUbud rice terrace tour", included: "Surfboard rental\nAccommodation\nDaily breakfast\nTransfers" },
    { title: "Coachella Music Festival", cat: "event", price: 599, dur: "3 days", loc: "Indio, CA, USA", rating: 4.5, reviews: 21000, img: "https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?w=600", highlights: "Top artist performances\nArt installations\nCelebrity sightings", included: "Festival pass\nCamping spot\nShuttle service" },
    { title: "Run a Marathon", cat: "goal", price: 149, dur: "16 weeks", loc: "Your city", rating: 4.4, reviews: 15000, img: "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=600", highlights: "Training plan included\nRace day support\nFinisher medal", included: "Training program\nRace entry\nFinisher t-shirt\nMedal" },
    { title: "Hot Air Balloon in Cappadocia", cat: "experience", price: 349, dur: "1 day", loc: "Cappadocia, Turkey", rating: 4.9, reviews: 9800, img: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=600", highlights: "Sunrise balloon flight\nFairy chimney views\nChampagne toast", included: "Balloon flight\nHotel pickup/dropoff\nBreakfast\nFlight certificate" },
    { title: "Great Barrier Reef Dive", cat: "trip", price: 1899, dur: "6 days", loc: "Cairns, Australia", rating: 4.8, reviews: 7400, img: "https://images.unsplash.com/photo-1546026423-cc4642628d2b?w=600", highlights: "Scuba diving certification\nSnorkeling with sea turtles\nIsland hopping", included: "PADI certification\nEquipment rental\nAccommodation\nSome meals" },
  ];
  const insert = db.prepare("INSERT INTO experiences (id, title, category, price, duration, location, rating, review_count, image_url, highlights, included, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  for (const s of seed) {
    const id = randomBytes(12).toString("hex");
    insert.run(id, s.title, s.cat, s.price, s.dur, s.loc, s.rating, s.reviews, s.img, s.highlights, s.included, `Experience the thrill of ${s.title.toLowerCase()} — an unforgettable adventure that will leave you with memories to last a lifetime.`);
  }
}

// ── Experience CRUD ─────────────────────────────────────────────────

export function getExperiences(category?: string, search?: string): Experience[] {
  const db = getDb();
  let sql = "SELECT * FROM experiences WHERE 1=1";
  const params: (string | number)[] = [];
  if (category && category !== "all") { sql += " AND category = ?"; params.push(category); }
  if (search) { sql += " AND (title LIKE ? OR location LIKE ?)"; params.push(`%${search}%`, `%${search}%`); }
  sql += " ORDER BY rating DESC";
  return (db.prepare(sql).all(...params) as Record<string, unknown>[]).map(rowToExp);
}

export function getExperience(id: string): Experience | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM experiences WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? rowToExp(row) : null;
}

export function createBooking(userId: string, expId: string, date: string, participants: number, total: number): Booking {
  const db = getDb();
  const id = randomBytes(16).toString("hex");
  db.prepare("INSERT INTO bookings (id, user_id, experience_id, booking_date, participants, total_price) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, userId, expId, date, participants, total);
  const row = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id) as Record<string, unknown>;
  return {
    id: String(row.id), user_id: String(row.user_id), experience_id: String(row.experience_id),
    booking_date: String(row.booking_date), participants: Number(row.participants),
    total_price: Number(row.total_price), status: String(row.status), created_at: String(row.created_at),
  };
}

export function getUserBookings(userId: string): Booking[] {
  const db = getDb();
  return (db.prepare("SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC").all(userId) as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), user_id: String(r.user_id), experience_id: String(r.experience_id),
      booking_date: String(r.booking_date), participants: Number(r.participants),
      total_price: Number(r.total_price), status: String(r.status), created_at: String(r.created_at) })
  );
}
// ── Social Feed Functions ──────────────────────────────────────────

export type FeedPost = {
  id: string;
  user_id: string;
  type: "achievement" | "planning" | "challenge" | "friend_joined";
  item_id: string | null;
  caption: string;
  image_url: string;
  created_at: string;
  user_name?: string;
  item_title?: string;
  reaction_count?: number;
  comment_count?: number;
  user_reacted?: boolean;
};

export type SocialComment = {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  user_name?: string;
};

export function createFeedPost(userId: string, type: string, itemId?: string, caption?: string, imageUrl?: string) {
  const db = getDb();
  const id = randomBytes(12).toString("hex");
  db.prepare("INSERT INTO feed_posts (id, user_id, type, item_id, caption, image_url) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, userId, type, itemId || null, caption || "", imageUrl || "");
  return getFeedPost(id);
}

export function getFeedPost(id: string) {
  const db = getDb();
  const row = db.prepare(`SELECT fp.*, u.name as user_name FROM feed_posts fp JOIN users u ON fp.user_id = u.id WHERE fp.id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { id: String(row.id), user_id: String(row.user_id), type: String(row.type), item_id: row.item_id ? String(row.item_id) : null, caption: String(row.caption), image_url: String(row.image_url), created_at: String(row.created_at), user_name: String(row.user_name), reaction_count: 0, comment_count: 0, user_reacted: false };
}

export function getFeedPosts(userId: string) {
  const db = getDb();
  const followIds = (db.prepare("SELECT followee_id FROM follows WHERE follower_id = ?").all(userId) as any[]).map((r) => r.followee_id);
  followIds.push(userId);
  const placeholders = followIds.map(() => "?").join(",");
  const rows = db.prepare(`SELECT fp.*, u.name as user_name, bi.title as item_title,
    (SELECT COUNT(*) FROM reactions WHERE post_id = fp.id) as reaction_count,
    (SELECT COUNT(*) FROM comments WHERE post_id = fp.id) as comment_count,
    CASE WHEN (SELECT COUNT(*) FROM reactions WHERE post_id = fp.id AND user_id = ?) > 0 THEN 1 ELSE 0 END as user_reacted
    FROM feed_posts fp JOIN users u ON fp.user_id = u.id
    LEFT JOIN bucket_items bi ON fp.item_id = bi.id
    WHERE fp.user_id IN (${placeholders})
    ORDER BY fp.created_at DESC LIMIT 50`).all(userId, ...followIds) as Record<string, unknown>[];
  return rows.map((row) => ({ id: String(row.id), user_id: String(row.user_id), type: String(row.type), item_id: row.item_id ? String(row.item_id) : null, caption: String(row.caption), image_url: String(row.image_url), created_at: String(row.created_at), user_name: String(row.user_name), item_title: row.item_title ? String(row.item_title) : undefined, reaction_count: Number(row.reaction_count), comment_count: Number(row.comment_count), user_reacted: Boolean(row.user_reacted) }));
}

export function toggleReaction(postId: string, userId: string) {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM reactions WHERE post_id = ? AND user_id = ?").get(postId, userId);
  if (existing) { db.prepare("DELETE FROM reactions WHERE post_id = ? AND user_id = ?").run(postId, userId); return false; }
  const id = randomBytes(12).toString("hex");
  db.prepare("INSERT INTO reactions (id, post_id, user_id, emoji) VALUES (?, ?, ?, '❤️')").run(id, postId, userId);
  return true;
}

export function addComment(postId: string, userId: string, body: string) {
  const db = getDb();
  const id = randomBytes(12).toString("hex");
  db.prepare("INSERT INTO comments (id, post_id, user_id, body) VALUES (?, ?, ?, ?)").run(id, postId, userId, body);
  const row = db.prepare("SELECT c.*, u.name as user_name FROM comments c JOIN users u ON c.user_id = u.id WHERE c.id = ?").get(id) as Record<string, unknown>;
  return { id: String(row.id), post_id: String(row.post_id), user_id: String(row.user_id), body: String(row.body), created_at: String(row.created_at), user_name: String(row.user_name) };
}

export function getComments(postId: string) {
  const db = getDb();
  return (db.prepare("SELECT c.*, u.name as user_name FROM comments c JOIN users u ON c.user_id = u.id WHERE c.post_id = ? ORDER BY c.created_at ASC").all(postId) as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), post_id: String(r.post_id), user_id: String(r.user_id), body: String(r.body), created_at: String(r.created_at), user_name: String(r.user_name) })
  );
}

export function followUser(followerId: string, followeeId: string) {
  getDb().prepare("INSERT OR IGNORE INTO follows (follower_id, followee_id) VALUES (?, ?)").run(followerId, followeeId);
}

export function unfollowUser(followerId: string, followeeId: string) {
  getDb().prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").run(followerId, followeeId);
}

export function getFollowers(userId: string) {
  return (getDb().prepare("SELECT follower_id FROM follows WHERE followee_id = ?").all(userId) as any[]).map((r) => r.follower_id);
}

export function getFollowing(userId: string) {
  return (getDb().prepare("SELECT followee_id FROM follows WHERE follower_id = ?").all(userId) as any[]).map((r) => r.followee_id);
}

// ── Challenge Functions ─────────────────────────────────────────────────

export type Challenge = {
  id: string;
  creator_id: string;
  name: string;
  type: "race" | "coop" | "score";
  deadline: string;
  status: "active" | "pending" | "completed";
  created_at: string;
  creator_name?: string;
  participant_count?: number;
  progress?: number;
};

export type ChallengeParticipant = {
  id: string;
  challenge_id: string;
  user_id: string;
  status: "pending" | "accepted" | "declined";
  score: number;
  completed_at: string | null;
  created_at: string;
  user_name?: string;
  progress?: number;
};

export type ChallengeItem = {
  id: string;
  challenge_id: string;
  bucket_item_id: string;
  user_id: string;
  title: string;
  completed: number;
  created_at: string;
};

export function getUsers(search?: string) {
  const db = getDb();
  if (search) {
    return (db.prepare("SELECT id, name, email FROM users WHERE (name LIKE ? OR email LIKE ?) LIMIT 20").all(`%${search}%`, `%${search}%`) as Record<string, unknown>[]).map(
      (r) => ({ id: String(r.id), name: String(r.name), email: String(r.email) })
    );
  }
  return (db.prepare("SELECT id, name, email FROM users ORDER BY name ASC LIMIT 50").all() as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), name: String(r.name), email: String(r.email) })
  );
}

export function createChallenge(creatorId: string, name: string, type: string, deadline: string, participantIds: string[], itemTitles: string[]) {
  const db = getDb();
  const id = randomBytes(12).toString("hex");
  db.prepare("INSERT INTO challenges (id, creator_id, name, type, deadline, status) VALUES (?, ?, ?, ?, ?, 'active')").run(id, creatorId, name, type, deadline);
  // Add creator as accepted participant
  const cpId = randomBytes(12).toString("hex");
  db.prepare("INSERT INTO challenge_participants (id, challenge_id, user_id, status) VALUES (?, ?, ?, 'accepted')").run(cpId, id, creatorId);
  // Add other participants
  for (const pid of participantIds) {
    if (pid === creatorId) continue;
    const cpid = randomBytes(12).toString("hex");
    db.prepare("INSERT INTO challenge_participants (id, challenge_id, user_id, status) VALUES (?, ?, ?, 'pending')").run(cpid, id, pid);
  }
  // Add items for the creator
  for (const title of itemTitles) {
    const ciId = randomBytes(12).toString("hex");
    const biId = randomBytes(8).toString("hex");
    db.prepare("INSERT INTO challenge_items (id, challenge_id, bucket_item_id, user_id, title) VALUES (?, ?, ?, ?, ?)").run(ciId, id, biId, creatorId, title);
  }
  return getChallenge(id, creatorId);
}

export function getChallenge(challengeId: string, userId: string) {
  const db = getDb();
  const row = db.prepare(`SELECT c.*, u.name as creator_name,
    (SELECT COUNT(*) FROM challenge_participants WHERE challenge_id = c.id AND status = 'accepted') as participant_count
    FROM challenges c JOIN users u ON c.creator_id = u.id WHERE c.id = ?`).get(challengeId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const challenge: Challenge = {
    id: String(row.id), creator_id: String(row.creator_id), name: String(row.name),
    type: String(row.type) as Challenge["type"], deadline: String(row.deadline),
    status: String(row.status) as Challenge["status"], created_at: String(row.created_at),
    creator_name: String(row.creator_name), participant_count: Number(row.participant_count),
  };
  // Get participants
  const participants = (db.prepare(`SELECT cp.*, u.name as user_name FROM challenge_participants cp JOIN users u ON cp.user_id = u.id WHERE cp.challenge_id = ? ORDER BY cp.created_at`).all(challengeId) as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), challenge_id: String(r.challenge_id), user_id: String(r.user_id), status: String(r.status) as ChallengeParticipant["status"], score: Number(r.score), completed_at: r.completed_at ? String(r.completed_at) : null, created_at: String(r.created_at), user_name: String(r.user_name) })
  );
  // Get items
  const items = (db.prepare("SELECT * FROM challenge_items WHERE challenge_id = ? ORDER BY created_at").all(challengeId) as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), challenge_id: String(r.challenge_id), bucket_item_id: String(r.bucket_item_id), user_id: String(r.user_id), title: String(r.title), completed: Number(r.completed), created_at: String(r.created_at) })
  );
  // Calculate progress for each participant
  const totalItems = items.length;
  const participantsWithProgress = participants.map((p) => {
    const completedItems = items.filter((i) => i.user_id === p.user_id && i.completed).length;
    return { ...p, progress: totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0 };
  });
  return { challenge, participants: participantsWithProgress, items };
}

export function getUserChallenges(userId: string, status?: string) {
  const db = getDb();
  let sql = `SELECT c.*, u.name as creator_name,
    (SELECT COUNT(*) FROM challenge_participants WHERE challenge_id = c.id AND status = 'accepted') as participant_count
    FROM challenges c JOIN users u ON c.creator_id = u.id
    WHERE c.id IN (SELECT challenge_id FROM challenge_participants WHERE user_id = ?)`;
  const params: (string | number)[] = [userId];
  if (status) { sql += " AND c.status = ?"; params.push(status); }
  sql += " ORDER BY c.created_at DESC";
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id), creator_id: String(row.creator_id), name: String(row.name),
    type: String(row.type) as Challenge["type"], deadline: String(row.deadline),
    status: String(row.status) as Challenge["status"], created_at: String(row.created_at),
    creator_name: String(row.creator_name), participant_count: Number(row.participant_count),
  }));
}

export function acceptChallenge(challengeId: string, userId: string) {
  const db = getDb();
  db.prepare("UPDATE challenge_participants SET status = 'accepted' WHERE challenge_id = ? AND user_id = ?").run(challengeId, userId);
  return { ok: true };
}

export function declineChallenge(challengeId: string, userId: string) {
  const db = getDb();
  db.prepare("UPDATE challenge_participants SET status = 'declined' WHERE challenge_id = ? AND user_id = ?").run(challengeId, userId);
  return { ok: true };
}

export function completeChallengeItem(itemId: string, userId: string) {
  const db = getDb();
  db.prepare("UPDATE challenge_items SET completed = 1 WHERE id = ? AND user_id = ?").run(itemId, userId);
  const item = db.prepare("SELECT * FROM challenge_items WHERE id = ?").get(itemId) as Record<string, unknown> | undefined;
  if (item) {
    // Update participant score
    const challengeId = String(item.challenge_id);
    db.prepare("UPDATE challenge_participants SET score = score + 10 WHERE challenge_id = ? AND user_id = ?").run(challengeId, userId);
    // Check if all items completed for this user
    const total = db.prepare("SELECT COUNT(*) as c FROM challenge_items WHERE challenge_id = ? AND user_id = ?").get(challengeId, userId) as { c: number };
    const done = db.prepare("SELECT COUNT(*) as c FROM challenge_items WHERE challenge_id = ? AND user_id = ? AND completed = 1").get(challengeId, userId) as { c: number };
    if (total.c === done.c) {
      db.prepare("UPDATE challenge_participants SET completed_at = datetime('now') WHERE challenge_id = ? AND user_id = ?").run(challengeId, userId);
    }
    // Check if all participants completed
    const allParticipants = db.prepare("SELECT COUNT(*) as c FROM challenge_participants WHERE challenge_id = ? AND status = 'accepted'").get(challengeId) as { c: number };
    const allDone = db.prepare("SELECT COUNT(*) as c FROM challenge_participants WHERE challenge_id = ? AND status = 'accepted' AND completed_at IS NOT NULL").get(challengeId) as { c: number };
    if (allParticipants.c === allDone.c) {
      db.prepare("UPDATE challenges SET status = 'completed' WHERE id = ?").run(challengeId);
    }
  }
  return { ok: true };
}

export function addChallengeItem(challengeId: string, userId: string, title: string) {
  const db = getDb();
  const id = randomBytes(12).toString("hex");
  const biId = randomBytes(8).toString("hex");
  db.prepare("INSERT INTO challenge_items (id, challenge_id, bucket_item_id, user_id, title) VALUES (?, ?, ?, ?, ?)").run(id, challengeId, biId, userId, title);
  return { id, title, challenge_id: challengeId, user_id: userId, completed: 0, created_at: new Date().toISOString() };
}

export function getChallengeInvites(userId: string) {
  const db = getDb();
  return (db.prepare(`SELECT c.*, u.name as creator_name, cp.status as participant_status
    FROM challenges c JOIN users u ON c.creator_id = u.id
    JOIN challenge_participants cp ON cp.challenge_id = c.id AND cp.user_id = ?
    WHERE cp.status = 'pending' ORDER BY c.created_at DESC`).all(userId) as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), creator_id: String(r.creator_id), name: String(r.name), type: String(r.type) as Challenge["type"], deadline: String(r.deadline), status: String(r.status) as Challenge["status"], created_at: String(r.created_at), creator_name: String(r.creator_name), participant_status: String(r.participant_status) })
  );
}

// ── Waitlist Functions ─────────────────────────────────────────────────

export function joinWaitlist(email: string) {
  const db = getDb();
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Valid email is required" };
  }
  const existing = db.prepare("SELECT id FROM waitlist_emails WHERE email = ?").get(email.toLowerCase().trim());
  if (existing) {
    return { ok: true, message: "You're already on the waitlist!" };
  }
  const id = randomBytes(12).toString("hex");
  db.prepare("INSERT INTO waitlist_emails (id, email) VALUES (?, ?)").run(id, email.toLowerCase().trim());
  return { ok: true, message: "You're on the list! We'll be in touch." };
}

export function getWaitlistEmails() {
  const db = getDb();
  return (db.prepare("SELECT * FROM waitlist_emails ORDER BY created_at DESC").all() as Record<string, unknown>[]).map(
    (r) => ({ id: String(r.id), email: String(r.email), created_at: String(r.created_at) })
  );
}

export function getWaitlistCount() {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) as c FROM waitlist_emails").get() as { c: number };
  return row.c;
}
