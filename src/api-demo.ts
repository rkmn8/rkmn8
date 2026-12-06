// Demo mode: runs entirely on this device with sample data so the club can try the app
// before the real accounts are connected. Nothing here is shared with anyone.
import type { Api, Table } from './api';
import type { ClubEvent, DirectoryEntry, Doc, DocAudience, Headline, Notice, Photo, Post, Profile, Reaction, RosterRow, Seat } from './types';
import { blobToDataUrl, shrinkImage } from './util';
import type { AppConfig, Prospect } from './apply/types';
import type { BankLine, LedgerEntry } from './finance/types';
import defaultConfig from './apply/defaults.json';

let demoConfig = structuredClone(defaultConfig) as unknown as AppConfig;

// Sample finances for the demo (this year).
const yr = new Date().getFullYear();
const L = (id: string, md: string, kind: 'income' | 'expense', category: string, amount: number, description: string, party = ''): LedgerEntry =>
  ({ id, entry_date: `${yr}-${md}`, kind, category, amount, description, party, receipt_path: kind === 'expense' && id !== 'l7' ? '/sample/shirt.jpg' : null, receipt_name: kind === 'expense' && id !== 'l7' ? 'receipt.jpg' : null, created_by: 'u03', created_at: `${yr}-${md}T12:00:00Z` });
const demoLedger: LedgerEntry[] = [
  L('l1', '01-12', 'income', 'Member dues', 1650, 'January meeting dues (15)'),
  L('l2', '02-03', 'expense', 'International dues', 540, 'Red Knights International per-capita', 'Red Knights International'),
  L('l3', '03-20', 'expense', 'Patches', 412.5, 'Rockers and center patches', 'Sample Patch Co.'),
  L('l4', '07-19', 'income', 'Ride registration', 3420, 'Annual ride registrations'),
  L('l5', '07-19', 'income', 'Ride raffle', 1185, 'Raffle tickets'),
  L('l6', '07-19', 'income', 'Ride 50/50', 640, 'Club half of the 50/50'),
  L('l7', '07-10', 'expense', 'Ride giveaways', 865.4, 'T-shirts and koozies for riders', 'Sample Print Shop'),
  L('l8', '08-02', 'income', 'Donations received', 250, 'Donation', 'Sample Auto Body'),
  L('l9', '09-14', 'expense', 'Donations to individuals', 1000, 'Help for a member’s family after a house fire'),
  L('l10', '10-05', 'expense', 'Branded apparel', 318.75, 'Chapter hoodies', 'Sample Apparel'),
];
const demoOpening: Record<number, number> = { [yr]: 4210.37 };
const demoBank: BankLine[] = [
  { id: 'k1', posted_on: `${yr}-02-04`, amount: -540, description: 'ACH RED KNIGHTS INTL', fingerprint: 'k1', entry_id: 'l2' },
  { id: 'k2', posted_on: `${yr}-03-21`, amount: -412.5, description: 'SAMPLE PATCH CO', fingerprint: 'k2', entry_id: null },
  { id: 'k3', posted_on: `${yr}-07-22`, amount: 3420, description: 'MOBILE DEPOSIT', fingerprint: 'k3', entry_id: null },
  { id: 'k4', posted_on: `${yr}-10-06`, amount: -318.75, description: 'SAMPLE APPAREL', fingerprint: 'k4', entry_id: 'l10' },
  { id: 'k5', posted_on: `${yr}-11-02`, amount: -24.99, description: 'POS PURCHASE HARDWARE STORE', fingerprint: 'k5', entry_id: null },
];
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const demoProspects: Prospect[] = [
  { id: 'pr1', first_name: 'Jamie', last_name: 'Applicant', phone: '(612) 555-0150', email: 'jamie@example.com', token: '11111111-1111-4111-8111-111111111111',
    status: 'submitted', invited_by: 'u01', invited_at: hoursAgo(50), submitted_at: hoursAgo(3), membership_type: 'Active',
    decided_by: null, decided_at: null, decision_note: null, roster_id: null, notes: null },
  { id: 'pr2', first_name: 'Drew', last_name: 'Prospect', phone: '(612) 555-0151', email: null, token: '22222222-2222-4222-8222-222222222222',
    status: 'invited', invited_by: 'u01', invited_at: hoursAgo(20), submitted_at: null, membership_type: null,
    decided_by: null, decided_at: null, decision_note: null, roster_id: null, notes: null },
];

interface DB {
  me: string;
  profiles: Profile[];
  seats: Seat[];
  events: ClubEvent[];
  headlines: Headline[];
  posts: Post[];
  reactions: Reaction[];
  notices: Notice[];
  photos: Photo[];
  docs: Doc[];
  roster: RosterRow[];
}

const KEY = 'rkmn8-demo-v3';
const rid = () => Math.random().toString(36).slice(2, 10);

function at(daysFromNow: number, hour: number, min = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, min, 0, 0);
  return d.toISOString();
}
function nthWeekday(monthOffset: number, weekday: number, n: number, hour: number) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1, hour);
  while (d.getDay() !== weekday) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7 * (n - 1));
  return d.toISOString();
}
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function person(id: string, full_name: string, road_name: string, role: 'member' | 'officer' = 'member'): Profile {
  return {
    id, full_name, road_name, role, status: 'active', photo_url: null, show_phone: true, show_email: true,
    mute_chat: false, joined_at: new Date().toISOString(),
    email: `${full_name.split(' ')[0]!.toLowerCase()}@example.com`, phone: '(612) 555-01' + id.slice(-2).padStart(2, '0'),
  };
}

function seed(): DB {
  const profiles = [
    person('u01', 'Sample Officer', 'Demo', 'officer'),
    person('u02', 'Pat Example', 'Throttle', 'officer'),
    person('u03', 'Chris Sample', 'Hydrant', 'officer'),
    person('u04', 'Jordan Test', 'Ladder', 'officer'),
    person('u05', 'Sam Placeholder', 'Smoke'),
    person('u06', 'Alex Demo', 'Spark'),
    person('u07', 'Taylor Mock', ''),
    { ...person('u08', 'New Rider', ''), status: 'pending' as const },
  ];
  profiles[0]!.email = 'mn8@redknightsmc.com';
  const now = new Date();
  const rideYear = now.getMonth() > 6 ? now.getFullYear() + 1 : now.getFullYear();
  const ride = new Date(rideYear, 6, 18, 9, 0);
  const rideEnd = new Date(rideYear, 6, 18, 17, 0);
  return {
    me: 'u01',
    profiles,
    seats: [
      { id: 's1', title: 'President', sort_order: 1, profile_id: 'u01' },
      { id: 's2', title: 'Vice-President', sort_order: 2, profile_id: 'u02' },
      { id: 's3', title: 'Vice-President', sort_order: 3, profile_id: null },
      { id: 's4', title: 'Secretary', sort_order: 4, profile_id: null },
      { id: 's5', title: 'Treasurer', sort_order: 5, profile_id: 'u03' },
      { id: 's6', title: 'Quartermaster', sort_order: 6, profile_id: null },
      { id: 's7', title: 'Road Captain', sort_order: 7, profile_id: 'u04' },
      { id: 's8', title: 'Road Captain', sort_order: 8, profile_id: null },
    ],
    roster: [
      ['Sample', 'Officer', 'President', 'u01'], ['Pat', 'Example', 'Vice-President', 'u02'],
      ['Chris', 'Sample', 'Treasurer', 'u03'], ['Jordan', 'Test', 'Road Captain', 'u04'],
      ['Sam', 'Placeholder', null, 'u05'], ['Alex', 'Demo', null, 'u06'], ['Taylor', 'Mock', null, 'u07'],
      ['Casey', 'Notonapp', 'Secretary', null], ['Riley', 'Notyet', null, null],
    ].map(([first_name, last_name, office, profile_id], i) => ({
      id: `r${i}`, first_name: first_name!, last_name: last_name!, office, profile_id,
      email: `${first_name!.toLowerCase()}@example.com`, phone: `(612) 555-01${String(i).padStart(2, '0')}`,
      address: '123 Sample St', city: 'Anytown', state: 'MN', zip: '55000', category: i < 3 ? 'Charter' : 'Active',
      member_since: '2020-05-01', active: true, invited_at: null,
    })),
    events: [
      {
        id: 'e1', title: 'Monthly Chapter Meeting', category: 'meeting', starts_at: nthWeekday(0, 2, 2, 19),
        ends_at: null, all_day: false, location_name: 'Sample Fire Hall', address: '123 Main St, Anytown, MN',
        details: 'Sample meeting. Officers can edit or delete this.',
      },
      {
        id: 'e2', title: 'Monthly Chapter Meeting', category: 'meeting', starts_at: nthWeekday(1, 2, 2, 19),
        ends_at: null, all_day: false, location_name: 'Sample Fire Hall', address: '123 Main St, Anytown, MN', details: '',
      },
      {
        id: 'e3', title: 'Holiday Party', category: 'other', starts_at: at(14, 18), ends_at: at(14, 22), all_day: false,
        location_name: 'Sample Bar & Grill', address: '', details: 'Bring a gift for the toy drive.',
      },
      {
        id: 'e4', title: 'Chapter 5 Spring Kickoff Ride', category: 'chapter_ride', starts_at: at(130, 10),
        ends_at: null, all_day: false, location_name: 'Sample Harley Dealer', address: 'Anytown, MN',
        details: 'KSU 10:00. Sample event from another chapter.',
      },
      {
        id: 'e5', title: 'RKMN8 Annual Ride', category: 'our_ride', starts_at: ride.toISOString(),
        ends_at: rideEnd.toISOString(), all_day: false, location_name: 'Start: Sample Station 1', address: '',
        details: 'Registration 8:00, KSU 9:00. Sample — replace with the real ride details.',
      },
    ],
    headlines: [
      {
        id: 'h1', title: 'Welcome to the new club app', created_by: 'u01', created_at: ago(2),
        body: 'Officer announcements land here and buzz every member’s phone. Use the Chat tab to talk it over.',
      },
      {
        id: 'h2', title: 'Dues reminder', created_by: 'u03', created_at: ago(50),
        body: 'Sample dispatch: annual dues are due at the January meeting.',
      },
    ],
    posts: [
      { id: 'p1', body: 'Anyone riding up for the Chapter 5 kickoff this spring?', parent_id: null, created_by: 'u05', created_at: ago(5), mentions: [] },
      { id: 'p2', body: 'I’m in, weather permitting.', parent_id: 'p1', created_by: 'u06', created_at: ago(4), mentions: [] },
      { id: 'p3', body: 'Count me in. Meet at the hall at 9?', parent_id: 'p1', created_by: 'u04', created_at: ago(3), mentions: [] },
      { id: 'p4', body: 'Great turnout at the meeting last night. Thanks all!', parent_id: null, created_by: 'u02', created_at: ago(30), mentions: [] },
    ],
    notices: [
      { id: 'n1', title: 'Pat tagged you in Chat', body: 'Thanks @Sample Officer for organizing!', url: '/#feed', created_at: ago(1), read_at: null },
      { id: 'n2', title: 'Ride is ON for Saturday', body: 'Sample dispatch: KSU at 9:00 from the hall.', url: '/#headlines', created_at: ago(6), read_at: null },
      { id: 'n3', title: 'Smoke in Chat', body: 'Anyone riding up for the Chapter 5 kickoff this spring?', url: '/#feed', created_at: ago(30), read_at: ago(29) },
    ],
    reactions: [
      { post_id: 'p1', user_id: 'u02', kind: 'ride' }, { post_id: 'p1', user_id: 'u04', kind: 'ride' }, { post_id: 'p4', user_id: 'u05', kind: 'fire' },
    ],
    photos: [
      { id: 'ph1', url: '/sample/shirt.jpg', caption: 'New club shirts', status: 'approved', uploaded_by: 'u02', created_at: ago(20) },
      { id: 'ph2', url: '/logo.png', caption: 'Chapter 8 patch', status: 'approved', uploaded_by: 'u01', created_at: ago(40) },
      { id: 'ph3', url: '/sample/shirt.jpg', caption: 'Waiting for approval (sample)', status: 'pending', uploaded_by: 'u06', created_at: ago(1) },
    ],
    docs: [{ id: 'd1', title: 'Chapter Bylaws (sample)', url: '/sample/bylaws.html', updated_at: ago(24 * 30), audience: 'members', prospect_id: null }],
  };
}

export function demoApi(): Api {
  let db: DB;
  try {
    db = JSON.parse(localStorage.getItem(KEY) || '') as DB;
  } catch {
    db = seed();
  }
  db.reactions ??= [];
  db.notices ??= [];
  db.posts.forEach((p) => { p.mentions ??= []; });
  const listeners = new Map<Table, Set<() => void>>();
  const authListeners = new Set<() => void>();
  const save = (table?: Table) => {
    localStorage.setItem(KEY, JSON.stringify(db));
    if (table) listeners.get(table)?.forEach((f) => f());
  };
  save();
  const wait = () => new Promise((r) => setTimeout(r, 120));

  return {
    demo: true,
    async currentUserId() { return db.me || null; },
    onAuthChange(cb) { authListeners.add(cb); return () => authListeners.delete(cb); },
    async sendCode() { await wait(); },
    async verifyCode() { db.me = 'u01'; save(); authListeners.forEach((f) => f()); },
    async signOut() { db.me = ''; save(); authListeners.forEach((f) => f()); },

    async me() { return db.profiles.find((p) => p.id === db.me) ?? null; },
    async updateMe(patch) {
      const p = db.profiles.find((x) => x.id === db.me)!;
      Object.assign(p, { full_name: patch.full_name, road_name: patch.road_name, phone: patch.phone, show_phone: patch.show_phone, show_email: patch.show_email });
      save();
    },
    async uploadAvatar(file) {
      db.profiles.find((x) => x.id === db.me)!.photo_url = await blobToDataUrl(await shrinkImage(file, 300));
      save();
    },
    async listMembers() { return [...db.profiles].sort((a, b) => a.full_name.localeCompare(b.full_name)); },
    async updateMember(id, patch) { Object.assign(db.profiles.find((p) => p.id === id)!, patch); save(); },
    async removeMember(id) { db.profiles = db.profiles.filter((p) => p.id !== id); save(); },

    async listSeats() { return [...db.seats].sort((a, b) => a.sort_order - b.sort_order); },
    async saveSeat(seat) {
      const s = seat.id && db.seats.find((x) => x.id === seat.id);
      if (s) Object.assign(s, seat);
      else db.seats.push({ id: rid(), sort_order: db.seats.length + 1, profile_id: null, ...seat });
      save();
    },
    async deleteSeat(id) { db.seats = db.seats.filter((s) => s.id !== id); save(); },

    async listEvents() { return [...db.events].sort((a, b) => a.starts_at.localeCompare(b.starts_at)); },
    async saveEvent(ev) {
      const existing = ev.id && db.events.find((x) => x.id === ev.id);
      if (existing) { Object.assign(existing, ev); save('events'); return existing.id; }
      const id = rid();
      db.events.push({ ...ev, id });
      save('events');
      return id;
    },
    async deleteEvent(id) { db.events = db.events.filter((e) => e.id !== id); save('events'); },
    async calendarFeedUrl() { return null; },
    async resetCalendarFeed() {},

    async listHeadlines() { return [...db.headlines].sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async createHeadline(title, body) {
      const id = rid();
      db.headlines.push({ id, title, body, created_by: db.me, created_at: new Date().toISOString() });
      save('headlines');
      return id;
    },
    async deleteHeadline(id) { db.headlines = db.headlines.filter((h) => h.id !== id); save('headlines'); },
    async listPosts() { return [...db.posts].sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async createPost(body, parent_id, mentions = []) {
      const id = rid();
      db.posts.push({ id, body, parent_id, mentions, created_by: db.me, created_at: new Date().toISOString() });
      save('posts');
      return id;
    },
    async listReactions() { return [...db.reactions]; },
    async listNotices() { return [...db.notices].sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async markNoticesRead(ids) {
      const now = new Date().toISOString();
      db.notices.forEach((n) => { if (ids.includes(n.id) && !n.read_at) n.read_at = now; });
      save('notifications');
    },
    async setReaction(post_id, kind) {
      db.reactions = db.reactions.filter((r) => !(r.post_id === post_id && r.user_id === db.me));
      if (kind) db.reactions.push({ post_id, user_id: db.me, kind });
      save('post_reactions');
    },
    async deletePost(id) { db.posts = db.posts.filter((p) => p.id !== id && p.parent_id !== id); save('posts'); },
    subscribe(table, cb) {
      if (!listeners.has(table)) listeners.set(table, new Set());
      listeners.get(table)!.add(cb);
      return () => listeners.get(table)!.delete(cb);
    },

    async listPhotos() { return [...db.photos].sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async uploadPhoto(file, caption) {
      const url = await blobToDataUrl(await shrinkImage(file, 1200));
      db.photos.push({ id: rid(), url, caption, status: 'pending', uploaded_by: db.me, created_at: new Date().toISOString() });
      save();
    },
    async approvePhoto(id) { db.photos.find((p) => p.id === id)!.status = 'approved'; save(); },
    async deletePhoto(id) { db.photos = db.photos.filter((p) => p.id !== id); save(); },

    async listDocs(audience: DocAudience) { return db.docs.filter((d) => (d.audience ?? 'members') === audience); },
    async uploadDoc(title, file, { audience, prospectId }) {
      db.docs.push({ id: rid(), title, url: URL.createObjectURL(file), updated_at: new Date().toISOString(), audience, prospect_id: prospectId ?? null });
      save();
    },
    async deleteDoc(id) { db.docs = db.docs.filter((d) => d.id !== id); save(); },

    async savePushSubscription() {},
    async deletePushSubscription() {},
    async sendPush() {},

    async listDirectory(): Promise<DirectoryEntry[]> {
      return db.roster.filter((r) => r.active).map(({ address: _a, state: _s, zip: _z, active: _ac, invited_at: _i, ...r }) => ({
        ...r, has_account: !!r.profile_id,
      }));
    },
    async listRoster() { return [...db.roster].sort((a, b) => a.last_name.localeCompare(b.last_name)); },
    async saveRoster(row) {
      const existing = row.id && db.roster.find((r) => r.id === row.id);
      if (existing) { Object.assign(existing, row); save(); return existing; }
      const created: RosterRow = {
        email: null, phone: null, address: null, city: null, state: null, zip: null, category: null, office: null,
        member_since: null, active: true, profile_id: null, invited_at: null, ...row, id: rid(),
      };
      db.roster.push(created); save(); return created;
    },
    async emailInvite(id) { db.roster.find((r) => r.id === id)!.invited_at = new Date().toISOString(); save(); return 'invite'; },
    async linkRoster(id, profileId) { db.roster.find((r) => r.id === id)!.profile_id = profileId; save(); },
    async listStatusLog() { return []; },
    async canManageApplications() { return true; },
    async listProspects() { return demoProspects; },
    async addProspect(p) {
      const row: Prospect = { id: rid(), token: crypto.randomUUID(), status: 'invited', invited_by: db.me, invited_at: new Date().toISOString(),
        submitted_at: null, membership_type: null, decided_by: null, decided_at: null, decision_note: null, roster_id: null, notes: null, ...p };
      demoProspects.unshift(row); return row;
    },
    async updateProspect(id, patch) { Object.assign(demoProspects.find((p) => p.id === id)!, patch); },
    async getApplication(prospectId) {
      const p = demoProspects.find((x) => x.id === prospectId);
      if (!p || p.status === 'invited') return null;
      return { id: 'a1', prospect_id: p.id, signed_name: `${p.first_name} ${p.last_name}`, signed_at: p.submitted_at!,
        signature_url: '/logo.png', user_agent: 'iPhone', ip: null, form_snapshot: { config: demoConfig, contacts: [] },
        answers: { membership_type: 'Active', first_name: p.first_name, last_name: p.last_name, email: p.email ?? '', cell_phone: p.phone ?? '',
          address: '12 Sample Ave', city: 'Anytown', state: 'MN', zip: '55000', country: 'USA', dob: '1985-04-02',
          fire_department: 'Anytown Fire', position: 'Firefighter / EMT', chief_name: 'Chief Sample', chief_phone: '(612) 555-0110',
          moto_make: 'Harley-Davidson', moto_model: 'Road King', moto_year: '2019', moto_endorsement: 'Yes', add_social: 'No', convicted: 'No' } };
    },
    async decideApplication(prospectId, decision, membershipType) {
      Object.assign(demoProspects.find((p) => p.id === prospectId)!, { status: decision, membership_type: membershipType, decided_at: new Date().toISOString(), decided_by: db.me });
    },
    async getAppSettings() { return demoConfig; },
    async inviteProspect(p) {
      const row: Prospect = { id: rid(), token: crypto.randomUUID(), status: 'invited', invited_by: db.me, invited_at: new Date().toISOString(),
        submitted_at: null, membership_type: null, decided_by: null, decided_at: null, decision_note: null, roster_id: null, notes: null, ...p };
      demoProspects.unshift(row);
      return { token: row.token, invite_sms: demoConfig.invite_sms ?? null };
    },
    async saveAppSettings(config) { demoConfig = config; },
    async markInvited(id) { db.roster.find((r) => r.id === id)!.invited_at = new Date().toISOString(); save(); },

    // Finances: kept in memory for the demo (receipts as temporary object URLs).
    async canManageFinances() { return true; },
    async listLedger() { return [...demoLedger].sort((a, b) => b.entry_date.localeCompare(a.entry_date)); },
    async saveLedger(e, receipt, receiptName) {
      const { id, ...fields } = e;
      let row = id ? demoLedger.find((x) => x.id === id)! : undefined;
      if (!row) {
        row = { ...fields, id: rid(), created_by: db.me, created_at: new Date().toISOString(), receipt_path: null, receipt_name: null } as LedgerEntry;
        demoLedger.push(row);
      } else Object.assign(row, fields);
      if (receipt) { row.receipt_path = URL.createObjectURL(receipt); row.receipt_name = receiptName || (receipt instanceof File ? receipt.name : 'receipt'); }
      return { ...row };
    },
    async deleteLedger(id) {
      demoLedger.splice(demoLedger.findIndex((x) => x.id === id), 1);
      demoBank.forEach((l) => { if (l.entry_id === id) l.entry_id = null; });
    },
    async receiptUrl(path) { return path; },
    async listBankLines() { return demoBank.map((l) => ({ ...l })).sort((a, b) => b.posted_on.localeCompare(a.posted_on)); },
    async addBankLines(lines) {
      const have = new Set(demoBank.map((l) => l.fingerprint));
      const fresh = lines.filter((l) => !have.has(l.fingerprint));
      demoBank.push(...fresh.map((l) => ({ ...l, id: rid(), entry_id: null })));
      return fresh.length;
    },
    async listOpeningBalances() { return { ...demoOpening }; },
    async setOpeningBalance(year, amount) { if (amount === null) delete demoOpening[year]; else demoOpening[year] = amount; },
    async matchBankLine(lineId, entryId) { demoBank.find((l) => l.id === lineId)!.entry_id = entryId; },
  };
}

export function resetDemo() {
  localStorage.removeItem(KEY);
  location.reload();
}
