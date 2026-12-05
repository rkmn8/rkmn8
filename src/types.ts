export type Role = 'member' | 'officer';
export type MemberStatus = 'pending' | 'active' | 'inactive';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  road_name: string;
  phone: string;
  photo_url: string | null;
  role: Role;
  status: MemberStatus;
  show_phone: boolean;
  show_email: boolean;
  mute_chat: boolean;
  joined_at: string | null;
}

/** Directory row (get_roster_directory): no home addresses. */
export interface DirectoryEntry {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  category: string | null;
  office: string | null;
  member_since: string | null;
  profile_id: string | null;
  has_account: boolean;
}

/** Full roster row: officers only. */
export interface RosterRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  category: string | null;
  office: string | null;
  member_since: string | null;
  active: boolean;
  profile_id: string | null;
  invited_at: string | null;
}

export type PushType = 'headline' | 'event' | 'chat' | 'signup';

export interface Seat {
  id: string;
  title: string;
  sort_order: number;
  profile_id: string | null;
}

export type EventCategory = 'our_ride' | 'meeting' | 'chapter_ride' | 'other';

export interface ClubEvent {
  id: string;
  title: string;
  category: EventCategory;
  starts_at: string; // ISO
  ends_at: string | null;
  all_day: boolean;
  location_name: string;
  address: string;
  details: string;
}

export interface Headline {
  id: string;
  title: string;
  body: string;
  created_by: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  body: string;
  parent_id: string | null;
  created_by: string;
  created_at: string;
  /** Members tagged with @Name in the text. */
  mentions: string[];
}

/** One entry in the in-app notifications list (a copy of an alert that was sent). */
export interface Notice {
  id: string;
  title: string;
  body: string;
  url: string;
  created_at: string;
  read_at: string | null;
}

export type ReactionKind = 'like' | 'care' | 'sad' | 'laugh' | 'fire' | 'ride';
export interface Reaction {
  post_id: string;
  user_id: string;
  kind: ReactionKind;
}

export interface Photo {
  id: string;
  url: string;
  caption: string;
  status: 'pending' | 'approved';
  uploaded_by: string | null;
  created_at: string;
}

export type DocAudience = 'members' | 'officers';
export interface Doc {
  id: string;
  title: string;
  url: string;
  updated_at: string;
  audience: DocAudience;
  prospect_id: string | null;
}

export const CATEGORY: Record<EventCategory, { label: string; color: string }> = {
  our_ride: { label: 'Our Annual Ride', color: '#e0b040' },
  meeting: { label: 'Chapter Meeting', color: '#d8261c' },
  chapter_ride: { label: 'Other Chapter Ride', color: '#4f9fe0' },
  other: { label: 'Social / Other', color: '#9a9a9a' },
};
