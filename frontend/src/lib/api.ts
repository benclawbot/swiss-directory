const API_BASE = '/api/v1';

export interface Listing {
  id: string;
  business_name: string;
  trade_type: string;
  address: string;
  city: string;
  canton: string;
  postal_code: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  languages: string[];
  certifications: string[];
  insurance_compatible: boolean | null;
  description_de: string | null;
  description_fr: string | null;
  description_it: string | null;
  photos: string[];
  tier: 'free' | 'premium';
  average_rating: number | null;
  review_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  listing_id: string;
  reviewer_name: string;
  rating: number;
  text: string;
  verified: boolean;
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
  message: string | null;
  status: 'pending' | 'sent' | 'converted' | 'closed';
  consent_contact: boolean;
  consent_marketing: boolean;
  created_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    credentials: 'include',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<AuthResponse>;
}

export async function register(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    credentials: 'include',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<AuthResponse>;
}

export const api = {
  searchListings(params: Record<string, string | number | undefined>): Promise<PaginatedResponse<Listing>> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<PaginatedResponse<Listing>>(`/businesses?${qs}`);
  },

  getListing(id: string): Promise<Listing> {
    return request<Listing>(`/businesses/${id}`);
  },

  getReviews(listingId: string, page = 1): Promise<PaginatedResponse<Review>> {
    return request<PaginatedResponse<Review>>(`/reviews?listing_id=${listingId}&page=${page}&page_size=20`);
  },

  submitLead(data: {
    listing_id: string;
    customer_name: string;
    customer_email: string;
    customer_phone?: string;
    project_type: string;
    message?: string;
    consent_contact: boolean;
    consent_marketing: boolean;
  }): Promise<unknown> {
    return request('/leads', { method: 'POST', body: JSON.stringify(data) });
  },

  submitReview(data: {
    listing_id: string;
    reviewer_name: string;
    rating: number;
    text: string;
    consent_publish: boolean;
  }): Promise<unknown> {
    return request('/reviews', { method: 'POST', body: JSON.stringify(data) });
  },
};
