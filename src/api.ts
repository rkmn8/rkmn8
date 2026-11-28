import type { ClubEvent, Doc, Headline, Photo, Post, Profile, Seat } from './types';
import { supabaseApi } from './api-supabase';
import { demoApi } from './api-demo';

export type Table = 'posts' | 'headlines' | 'events';

export interface Api {
  demo: boolean;
  // auth
  currentUserId(): Promise<string | null>;
  onAuthChange(cb: () => void): () => void;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  // profiles
  me(): Promise<Profile | null>;
  updateMe(patch: Partial<Profile>): Promise<void>;
  uploadAvatar(file: File): Promise<void>;
  listMembers(): Promise<Profile[]>;
  updateMember(id: string, patch: Partial<Pick<Profile, 'status' | 'role'>>): Promise<void>;
  removeMember(id: string): Promise<void>;
  // officers
  listSeats(): Promise<Seat[]>;
  saveSeat(seat: Partial<Seat> & { title: string }): Promise<void>;
  deleteSeat(id: string): Promise<void>;
  // calendar
  listEvents(): Promise<ClubEvent[]>;
  saveEvent(ev: Omit<ClubEvent, 'id'> & { id?: string }): Promise<string>;
  deleteEvent(id: string): Promise<void>;
  calendarFeedUrl(): Promise<string | null>;
  resetCalendarFeed(): Promise<void>;
  // headlines + feed
  listHeadlines(): Promise<Headline[]>;
  createHeadline(title: string, body: string): Promise<string>;
  deleteHeadline(id: string): Promise<void>;
  listPosts(): Promise<Post[]>;
  createPost(body: string, parentId: string | null): Promise<void>;
  deletePost(id: string): Promise<void>;
  subscribe(table: Table, cb: () => void): () => void;
  // photos
  listPhotos(): Promise<Photo[]>;
  uploadPhoto(file: File, caption: string): Promise<void>;
  approvePhoto(id: string): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  // documents
  listDocs(): Promise<Doc[]>;
  uploadDoc(title: string, file: File): Promise<void>;
  deleteDoc(id: string): Promise<void>;
  // push
  pushPublicKey(): Promise<string>;
  savePushSubscription(sub: PushSubscription): Promise<void>;
  notify(type: 'headline' | 'event', id: string): Promise<void>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const api: Api = url && key ? supabaseApi(url, key) : demoApi();
