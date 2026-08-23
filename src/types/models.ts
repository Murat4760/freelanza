// Core data shapes — mirror supabase/schema.sql exactly.

export type Role = 'business' | 'freelancer';
export type GigStatus = 'open' | 'closed';
export type GigCategory = 'web_dev' | 'ugc_content' | 'social_media' | 'other';

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  created_at: string;
}

export interface Gig {
  id: string;
  business_id: string;
  title: string;
  description: string;
  category: GigCategory;
  budget_note: string | null;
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

/** interests.select('id, created_at, profiles:freelancer_id(full_name)') — gig detail */
export interface InterestRow {
  id: string;
  created_at: string;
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
