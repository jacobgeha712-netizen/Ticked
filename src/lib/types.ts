// Shared types for Ticked — safe to import from client code

export type User = {
  id: string;
  email: string;
  name: string;
  created_at: string;
};

export type BucketItem = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: "trip" | "event" | "experience" | "goal";
  target_date: string | null;
  location: string;
  image_url: string;
  completed: number;
  completion_photo: string;
  completion_caption: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type BucketItemInput = {
  title: string;
  description?: string;
  category?: string;
  target_date?: string;
  location?: string;
  image_url?: string;
};

export type AuthResult =
  | { ok: true; user: User }
  | { ok: false; error: string };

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