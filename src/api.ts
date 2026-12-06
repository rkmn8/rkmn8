import type { ClubEvent, DirectoryEntry, Doc, DocAudience, Headline, Notice, Photo, Post, Profile, PushType, Reaction, ReactionKind, RosterRow, Seat } from './types';
import type { AppConfig, Application, Prospect } from './apply/types';
import type { BankLine, LedgerEntry, NewBankLine } from './finance/types';
import { supabaseApi } from './api-supabase';
import { demoApi } from './api-demo';

export type Table = 'posts' | 'headlines' | 'events' | 'post_reactions' | 'notifications';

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
  createPost(body: string, parentId: string | null, mentions?: string[]): Promise<string>;
  listReactions(): Promise<Reaction[]>;
  /** My notifications, newest first (last 60 days). */
  listNotices(): Promise<Notice[]>;
  markNoticesRead(ids: string[]): Promise<void>;
  /** Sets my reaction on a post (replacing any other), or removes it with null. */
  setReaction(postId: string, kind: ReactionKind | null): Promise<void>;
  deletePost(id: string): Promise<void>;
  subscribe(table: Table, cb: () => void): () => void;
  // photos
  listPhotos(): Promise<Photo[]>;
  uploadPhoto(file: File, caption: string): Promise<void>;
  approvePhoto(id: string): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  // documents
  /** Club information (members) or officer documents. */
  listDocs(audience: DocAudience): Promise<Doc[]>;
  uploadDoc(title: string, file: Blob, opts: { audience: DocAudience; fileName?: string; prospectId?: string }): Promise<void>;
  deleteDoc(id: string): Promise<void>;
  // push
  savePushSubscription(sub: PushSubscription): Promise<void>;
  deletePushSubscription(endpoint: string): Promise<void>;
  /** Fire an alert; the server builds the message and picks recipients. Never throws. */
  sendPush(type: PushType, id?: string): Promise<void>;
  // roster (directory for members; full roster + invites for officers)
  listDirectory(): Promise<DirectoryEntry[]>;
  listRoster(): Promise<RosterRow[]>;
  saveRoster(row: Partial<RosterRow> & { first_name: string; last_name: string }): Promise<RosterRow>;
  /** Email invite via invite-member; returns what was sent. */
  emailInvite(rosterId: string): Promise<'invite' | 'code' | 'already_member'>;
  markInvited(rosterId: string): Promise<void>;
  /** Link a roster entry to an app account (or unlink with null). Officers only. */
  linkRoster(rosterId: string, profileId: string | null): Promise<void>;
  // membership applications (officers)
  canManageApplications(): Promise<boolean>;
  /** Recent access / officer-rights changes (who changed whom, when). Officers only. */
  listStatusLog(): Promise<{ profile_id: string; old_status: string | null; new_status: string; old_role: string | null; new_role: string; changed_by: string | null; changed_at: string }[]>;
  listProspects(): Promise<Prospect[]>;
  addProspect(p: { first_name: string; last_name: string; phone: string | null; email: string | null }): Promise<Prospect>;
  updateProspect(id: string, patch: Partial<Pick<Prospect, 'first_name' | 'last_name' | 'phone' | 'email' | 'notes' | 'status' | 'invited_at'>>): Promise<void>;
  getApplication(prospectId: string): Promise<Application | null>;
  decideApplication(prospectId: string, decision: 'accepted' | 'rejected', membershipType: string | null, note: string): Promise<void>;
  getAppSettings(): Promise<AppConfig>;
  /** Any member: create a prospect and get back only their link token and the invite text wording. */
  inviteProspect(p: { first_name: string; last_name: string; phone: string; email: string | null }): Promise<{ token: string; invite_sms: string | null }>;
  saveAppSettings(config: AppConfig): Promise<void>;
  // finances (President, Treasurer, Quartermaster)
  canManageFinances(): Promise<boolean>;
  listLedger(): Promise<LedgerEntry[]>;
  /** Saves an entry; a new receipt file replaces the old one. */
  saveLedger(e: Omit<LedgerEntry, 'id' | 'created_by' | 'created_at' | 'receipt_path' | 'receipt_name'> & { id?: string }, receipt?: File | Blob | null, receiptName?: string): Promise<LedgerEntry>;
  deleteLedger(id: string): Promise<void>;
  receiptUrl(path: string): Promise<string>;
  listBankLines(): Promise<BankLine[]>;
  /** Adds bank lines, skipping ones already imported; returns how many were new. */
  addBankLines(lines: NewBankLine[]): Promise<number>;
  matchBankLine(lineId: string, entryId: string | null): Promise<void>;
  /** Starting (Jan 1) balances that were entered, by year. */
  listOpeningBalances(): Promise<Record<number, number>>;
  /** Sets a year's starting balance, or clears it (null) so it carries over from the year before. */
  setOpeningBalance(year: number, amount: number | null): Promise<void>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const api: Api = url && key ? supabaseApi(url, key) : demoApi();
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '';
