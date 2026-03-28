// Swiss Directory — TypeScript Types (matching schema.md / backend.md)

export type TradeType = 'hvac' | 'plumber' | 'electrician' | 'heat_pump' | 'other';
export type Tier = 'free' | 'premium';
export type LeadStatus = 'pending' | 'sent' | 'converted' | 'closed' | 'bounced';
export type ReviewRating = 1 | 2 | 3 | 4 | 5;

export interface Listing {
  id: string;
  owner_id: string | null;   // FK to users.id — null for unclaimed listings
  business_name: string;
  trade_type: TradeType;
  address: string;
  city: string;
  canton: string;
  postal_code: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  languages: string[];           // JSON array stored as string in DB
  certifications: string[];      // JSON array stored as string in DB
  insurance_compatible: number | null; // 0, 1, or null
  description_de: string | null;
  description_fr: string | null;
  description_it: string | null;
  photos: string[];              // JSON array
  tier: Tier;
  stripe_customer_id: string | null;
  is_active: number;             // 0 or 1
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  listing_id: string;
  reviewer_name: string;
  rating: ReviewRating;
  text: string;
  verified: number;              // 0 or 1
  response_text: string | null;
  created_at: string;
}

export interface Lead {
  id: string;
  listing_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  project_type: string;
  message: string;
  status: LeadStatus;
  amount_chf: number | null;
  created_at: string;
}

// Request bodies
export interface ListingCreate {
  owner_id?: string | null;  // FK to users.id — null for unclaimed listings
  business_name: string;
  trade_type: TradeType;
  address: string;
  city: string;
  canton?: string;
  postal_code: string;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  languages?: string[];
  certifications?: string[];
  insurance_compatible?: boolean | null;
  description_de?: string | null;
  description_fr?: string | null;
  description_it?: string | null;
}

export interface ListingUpdate {
  business_name?: string;
  trade_type?: TradeType;
  address?: string;
  city?: string;
  canton?: string;
  postal_code?: string;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  languages?: string[];
  certifications?: string[];
  insurance_compatible?: boolean | null;
  description_de?: string | null;
  description_fr?: string | null;
  description_it?: string | null;
  tier?: Tier;
}

export interface ReviewCreate {
  listing_id: string;
  reviewer_name: string;
  rating: ReviewRating;
  text: string;
  publication_consent?: boolean;  // required — reject if not explicitly granted
}

export interface LeadCreate {
  listing_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string | null;
  project_type: string;
  message: string;
  marketing_consent?: boolean;    // only store if explicitly granted (nDSG)
}

// Consent record types
export type ConsentType = 'listing_publication' | 'email_contact' | 'marketing' | 'publication_consent';
export type UserType = 'user' | 'reviewer' | 'lead';

export interface ConsentRecord {
  id: string;
  user_id: string;
  user_type: UserType;
  consent_type: ConsentType;
  granted: boolean;
  ip_address_hash: string;  // SHA-256, never raw
  user_agent: string | null;
  privacy_policy_version: string;
  created_at: string;
}

// Paginated response
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

// Error response
export interface ErrorResponse {
  error: string;
  code: string;
  detail?: string;
}

// Query params
export interface ListingQuery {
  trade_type?: TradeType;
  canton?: string;
  city?: string;
  tier?: Tier;
  page?: string;
  page_size?: string;
}

export interface ReviewQuery {
  listing_id?: string;
  rating?: string;
  verified?: string;
  page?: string;
  page_size?: string;
}
