// Core data shapes — mirror supabase/schema.sql exactly.

export type Role = 'business' | 'freelancer';
export type GigStatus = 'open' | 'closed';
export type GigCategory =
  | 'web_dev'
  | 'ugc_content'
  | 'social_media'
  | 'photography'
  | 'menu_design'
  | 'video_reels'
  | 'other';
/** Matches the profiles_district_valid CHECK; the ordered list lives in src/lib/districts.ts. */
export type District =
  | 'Beylikdüzü'
  | 'Avcılar'
  | 'Esenyurt'
  | 'Büyükçekmece'
  | 'Küçükçekmece'
  | 'Başakşehir'
  | 'Bahçelievler'
  | 'Bakırköy'
  | 'Beyoğlu'
  | 'Kadıköy'
  | 'Diğer';

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  district: District | null;
  bio: string | null;
  instagram: string | null;
  skills: string[] | null;
  /** set by account deletion (service_role only) */
  deleted_at: string | null;
  created_at: string;
}

/** The columns a user may update on their own profile (see the column grants). */
export type ProfileUpdate = Pick<Profile, 'full_name' | 'district' | 'bio' | 'instagram' | 'skills'>;

export interface Gig {
  id: string;
  business_id: string;
  title: string;
  description: string;
  category: GigCategory;
  budget_note: string | null;
  /** null only on gigs posted before T10 */
  district: District | null;
  /** true = the freelancer works at the business ("Yerinde") */
  is_onsite: boolean;
  /** whole Turkish lira, 0–1,000,000; optional and not a payment */
  price_try: number | null;
  status: GigStatus;
  created_at: string;
}

export interface Interest {
  id: string;
  gig_id: string;
  freelancer_id: string;
  created_at: string;
}

// --- Raw PostgREST join rows (what supabase-js actually returns) ------------

/** gigs.select('*, interests(count)') — business "My Gigs" list */
export interface GigListRow extends Gig {
  interests: { count: number }[];
}

/** gigs.select('*, profiles:business_id(full_name)') — freelancer feed */
export interface FeedRow extends Gig {
  profiles: { full_name: string } | null;
}

/** interests.select('id, created_at, freelancer_id, profiles:freelancer_id(full_name)') — gig detail */
export interface InterestRow {
  id: string;
  created_at: string;
  freelancer_id: string;
  profiles: { full_name: string } | null;
}

// --- View models used by screens --------------------------------------------

export interface GigWithInterestCount extends Gig {
  interest_count: number;
}

export interface FeedGig extends Gig {
  business_name: string;
  /** current freelancer already tapped "I'm Interested" */
  interested: boolean;
}

// --- V2: messaging + ratings/reviews ----------------------------------------

export interface Conversation {
  id: string;
  gig_id: string;
  business_id: string;
  freelancer_id: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
}

export interface JobCompletion {
  id: string;
  conversation_id: string;
  gig_id: string;
  business_id: string;
  freelancer_id: string;
  business_confirmed: boolean;
  freelancer_confirmed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  conversation_id: string;
  gig_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

/** reviews.select('*, profiles:reviewer_id(full_name)') — profile review list */
export interface ReviewRow extends Review {
  profiles: { full_name: string } | null;
}

/** public.conversation_summaries view row — feeds the conversations list screen. */
export interface ConversationSummary {
  conversation_id: string;
  gig_id: string;
  business_id: string;
  freelancer_id: string;
  created_at: string;
  gig_title: string;
  gig_status: GigStatus;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
}

/** public.profile_ratings view row. */
export interface ProfileRating {
  reviewee_id: string;
  review_count: number;
  average_rating: number | null;
}

/** ConversationSummary + the other participant's name, resolved client-side. */
export interface ConversationListItem extends ConversationSummary {
  other_party_id: string;
  other_party_name: string;
}

// --- T11: my applications ----------------------------------------------------

/**
 * interests.select('id, created_at, gigs(*, profiles:business_id(full_name))')
 * — the freelancer's own applications. `gigs` is null only if the gig isn't
 * readable (e.g. before migration 20260925130400 is applied, for closed gigs).
 */
export interface ApplicationRow {
  id: string;
  created_at: string;
  gigs: FeedRow | null;
}
