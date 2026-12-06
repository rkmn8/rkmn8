import { createClient } from '@supabase/supabase-js';
import type { Api } from './api';
import type { DirectoryEntry, Notice, Profile, Reaction, RosterRow } from './types';
import type { AppConfig, Application, Prospect } from './apply/types';
import type { BankLine, LedgerEntry } from './finance/types';
import { shrinkImage } from './util';

export function supabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  // Throws on error; the "| null" is dropped because a successful query returns data (or maybeSingle's null, handled by callers).
  const must = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => {
    if (r.error) throw new Error(r.error.message);
    return r.data as NonNullable<T>;
  };
  const uid = async () => (await sb.auth.getSession()).data.session?.user.id ?? null;

  async function signed(bucket: string, paths: (string | null)[]) {
    const list = [...new Set(paths.filter(Boolean) as string[])];
    if (!list.length) return new Map<string, string>();
    const { data } = await sb.storage.from(bucket).createSignedUrls(list, 60 * 60 * 24);
    return new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path!, d.signedUrl]));
  }

  async function withAvatars(rows: any[]): Promise<Profile[]> {
    const urls = await signed('avatars', rows.map((r) => r.photo_path));
    return rows.map(({ photo_path, ...r }) => ({ ...r, photo_url: photo_path ? urls.get(photo_path) ?? null : null }));
  }

  const ext = (f: File) => (f.name.split('.').pop() || 'jpg').toLowerCase();

  return {
    demo: false,

    currentUserId: uid,
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb());
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      must(await sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } }));
    },
    async verifyCode(email, code) {
      const e = email.trim().toLowerCase(), token = code.trim();
      const first = await sb.auth.verifyOtp({ email: e, token, type: 'email' });
      if (!first.error) return;
      // Codes from an invite email are type "invite"
      const second = await sb.auth.verifyOtp({ email: e, token, type: 'invite' });
      if (second.error) throw new Error('That code didn’t work. Check it, or request a new one.');
    },
    async signOut() {
      // Stop this phone getting the club's alerts once nobody is signed in on it.
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
          await sub.unsubscribe();
        }
      } catch { /* ignore */ }
      await sb.auth.signOut();
    },

    async me() {
      const id = await uid();
      if (!id) return null;
      const row = must(await sb.from('profiles').select('*').eq('id', id).maybeSingle());
      return row ? (await withAvatars([row]))[0] : null;
    },
    async updateMe(patch) {
      const id = await uid();
      const { full_name, road_name, phone, show_phone, show_email, mute_chat } = patch;
      must(await sb.from('profiles').update({ full_name, road_name, phone, show_phone, show_email, mute_chat }).eq('id', id!));
    },
    async uploadAvatar(file) {
      const id = await uid();
      const small = await shrinkImage(file, 600);
      const path = `${id}/avatar-${Date.now()}.jpg`;
      must(await sb.storage.from('avatars').upload(path, small, { contentType: 'image/jpeg' }));
      must(await sb.from('profiles').update({ photo_path: path }).eq('id', id!));
    },
    async listMembers() {
      return withAvatars(must(await sb.from('profiles').select('*').order('full_name')));
    },
    async updateMember(id, patch) {
      must(await sb.from('profiles').update(patch).eq('id', id));
    },
    async removeMember(id) {
      must(await sb.from('profiles').delete().eq('id', id));
    },

    async listSeats() {
      return must(await sb.from('officer_seats').select('*').order('sort_order'));
    },
    async saveSeat(seat) {
      if (seat.id) must(await sb.from('officer_seats').update(seat).eq('id', seat.id));
      else must(await sb.from('officer_seats').insert(seat));
    },
    async deleteSeat(id) {
      must(await sb.from('officer_seats').delete().eq('id', id));
    },

    async listEvents() {
      return must(await sb.from('events').select('*').order('starts_at'));
    },
    async saveEvent(ev) {
      const row = { ...ev, updated_at: new Date().toISOString() };
      if (ev.id) {
        must(await sb.from('events').update(row).eq('id', ev.id));
        return ev.id;
      }
      const created = must(await sb.from('events').insert({ ...row, created_by: await uid() }).select('id').single());
      return created.id as string;
    },
    async deleteEvent(id) {
      must(await sb.from('events').delete().eq('id', id));
    },
    async calendarFeedUrl() {
      const row = must(await sb.from('club_settings').select('calendar_token').maybeSingle());
      return row ? `${url}/functions/v1/calendar?token=${row.calendar_token}` : null;
    },
    async resetCalendarFeed() {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
      must(await sb.from('club_settings').update({ calendar_token: token }).eq('id', 1));
    },

    async listHeadlines() {
      return must(await sb.from('headlines').select('*').order('created_at', { ascending: false }).limit(200));
    },
    async createHeadline(title, body) {
      const row = must(await sb.from('headlines').insert({ title, body, created_by: await uid() }).select('id').single());
      return row.id as string;
    },
    async deleteHeadline(id) {
      must(await sb.from('headlines').delete().eq('id', id));
    },
    async listPosts() {
      return must(await sb.from('posts').select('*').order('created_at', { ascending: false }).limit(500));
    },
    async createPost(body, parentId, mentions = []) {
      const row = must(await sb.from('posts').insert({ body, parent_id: parentId, mentions, created_by: await uid() }).select('id').single());
      return row.id as string;
    },
    async listNotices() {
      return must(await sb.from('notifications').select('id,title,body,url,created_at,read_at').eq('user_id', await uid())
        .order('created_at', { ascending: false }).limit(100)) as Notice[];
    },
    async markNoticesRead(ids) {
      if (ids.length) must(await sb.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids));
    },
    async listReactions() {
      return must(await sb.from('post_reactions').select('post_id,user_id,kind').limit(5000)) as Reaction[];
    },
    async setReaction(postId, kind) {
      const me = await uid();
      if (kind) must(await sb.from('post_reactions').upsert({ post_id: postId, user_id: me, kind }, { onConflict: 'post_id,user_id' }));
      else must(await sb.from('post_reactions').delete().eq('post_id', postId).eq('user_id', me));
    },
    async deletePost(id) {
      must(await sb.from('posts').delete().eq('id', id));
    },
    subscribe(table, cb) {
      const ch = sb
        .channel(`rt-${table}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, () => cb())
        .subscribe();
      return () => void sb.removeChannel(ch);
    },

    async listPhotos() {
      const rows = must(await sb.from('photos').select('*').order('created_at', { ascending: false }));
      const urls = await signed('photos', rows.map((r: any) => r.storage_path));
      return rows.map(({ storage_path, ...r }: any) => ({ ...r, url: urls.get(storage_path) ?? '' }));
    },
    async uploadPhoto(file, caption) {
      const id = await uid();
      const small = await shrinkImage(file, 2000);
      const path = `${id}/${Date.now()}.jpg`;
      must(await sb.storage.from('photos').upload(path, small, { contentType: 'image/jpeg' }));
      must(await sb.from('photos').insert({ storage_path: path, caption, uploaded_by: id }));
    },
    async approvePhoto(id) {
      must(await sb.from('photos').update({ status: 'approved' }).eq('id', id));
    },
    async deletePhoto(id) {
      const row = must(await sb.from('photos').select('storage_path').eq('id', id).single());
      await sb.storage.from('photos').remove([row.storage_path]);
      must(await sb.from('photos').delete().eq('id', id));
    },

    async listDocs(audience) {
      const rows = must(await sb.from('documents').select('*').eq('audience', audience)
        .order('updated_at', { ascending: false }));
      const urls = await signed('docs', rows.map((r: any) => r.storage_path));
      return rows.map(({ storage_path, ...r }: any) => ({ ...r, url: urls.get(storage_path) ?? '' }));
    },
    async uploadDoc(title, file, { audience, fileName, prospectId }) {
      // Officer documents live under officers/ so the storage rules keep them from regular members.
      const name = (fileName ?? (file instanceof File ? file.name : `${title}.pdf`)).replace(/[^\w .()-]+/g, '').trim() || 'document';
      const path = `${audience === 'officers' ? 'officers' : 'club'}/${Date.now()}-${name.replace(/\s+/g, '_')}`;
      must(await sb.storage.from('docs').upload(path, file, { contentType: file.type || 'application/pdf' }));
      must(await sb.from('documents').insert({ title, storage_path: path, audience, prospect_id: prospectId ?? null }));
    },
    async deleteDoc(id) {
      const row = must(await sb.from('documents').select('storage_path').eq('id', id).single());
      await sb.storage.from('docs').remove([row.storage_path]);
      must(await sb.from('documents').delete().eq('id', id));
    },

    async savePushSubscription(sub) {
      const j = sub.toJSON();
      must(
        await sb.from('push_subscriptions').upsert({
          endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth, user_id: await uid(),
        }),
      );
    },
    async deletePushSubscription(endpoint) {
      must(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint));
    },
    async sendPush(type, id) {
      // Alerts are best-effort: a failed push must never block posting.
      await sb.functions.invoke('send-push', { body: { type, id } }).catch(() => {});
    },

    async listDirectory() {
      return must(await sb.rpc('get_roster_directory')) as DirectoryEntry[];
    },
    async listRoster() {
      return must(await sb.from('roster').select('*').order('last_name').order('first_name')) as RosterRow[];
    },
    async saveRoster(row) {
      const clean = { ...row, email: row.email?.trim().toLowerCase() || null };
      const { id, ...fields } = clean;
      delete (fields as { profile_id?: unknown }).profile_id;   // linked by the server on sign-up
      const res = id
        ? await sb.from('roster').update(fields).eq('id', id).select('*').single()
        : await sb.from('roster').insert(fields).select('*').single();
      if (res.error?.code === '23505') throw new Error('That person is already on the roster with this email. Open their existing entry instead.');
      return must(res) as RosterRow;
    },
    async emailInvite(rosterId) {
      const { data, error } = await sb.functions.invoke('invite-member', { body: { roster_id: rosterId } });
      if (error) {
        let msg = error.message;
        try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg; } catch { /* keep */ }
        throw new Error(msg);
      }
      return data.mode;
    },
    async linkRoster(rosterId, profileId) {
      must(await sb.rpc('link_roster_member', { p_roster_id: rosterId, p_profile_id: profileId }));
    },
    async listStatusLog() {
      return must(await sb.from('member_status_log').select('*').order('changed_at', { ascending: false }).limit(40)) as any;
    },
    async canManageApplications() {
      return !!must(await sb.rpc('can_manage_applications'));
    },
    async listProspects() {
      return must(await sb.from('prospects').select('*').order('invited_at', { ascending: false })) as Prospect[];
    },
    async addProspect(p) {
      return must(await sb.from('prospects').insert({ ...p, email: p.email?.trim().toLowerCase() || null }).select('*').single()) as Prospect;
    },
    async updateProspect(id, patch) {
      must(await sb.from('prospects').update(patch).eq('id', id));
    },
    async getApplication(prospectId) {
      const row = must(await sb.from('applications').select('*').eq('prospect_id', prospectId).maybeSingle()) as
        (Omit<Application, 'signature_url'> & { signature_path: string }) | null;
      if (!row) return null;
      const { data } = await sb.storage.from('applications').createSignedUrl(row.signature_path, 3600);
      const { signature_path: _p, ...rest } = row;
      return { ...rest, signature_url: data?.signedUrl ?? '' };
    },
    async decideApplication(prospectId, decision, membershipType, note) {
      must(await sb.rpc('decide_application', { p_prospect_id: prospectId, p_decision: decision, p_membership_type: membershipType, p_note: note }));
    },
    async inviteProspect(p) {
      const rows = must(await sb.rpc('invite_prospect', { p_first_name: p.first_name, p_last_name: p.last_name, p_phone: p.phone, p_email: p.email })) as
        { token: string; invite_sms: string | null }[];
      return rows[0];
    },
    async getAppSettings() {
      return (must(await sb.from('application_settings').select('config').eq('id', 1).single()) as { config: AppConfig }).config;
    },
    async saveAppSettings(config) {
      must(await sb.from('application_settings').update({ config, updated_at: new Date().toISOString(), updated_by: await uid() }).eq('id', 1));
    },
    async canManageFinances() {
      return !!must(await sb.rpc('can_manage_finances'));
    },
    async listLedger() {
      const rows = must(await sb.from('ledger_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(5000));
      return (rows as LedgerEntry[]).map((r) => ({ ...r, amount: Number(r.amount) }));
    },
    async saveLedger(e, receipt, receiptName) {
      const { id, ...fields } = e;
      let row = (id
        ? must(await sb.from('ledger_entries').update(fields).eq('id', id).select('*').single())
        : must(await sb.from('ledger_entries').insert(fields).select('*').single())) as LedgerEntry;
      if (receipt) {
        const name = (receiptName || (receipt instanceof File ? receipt.name : 'receipt')).replace(/[^\w .()-]+/g, '').replace(/\s+/g, '_') || 'receipt';
        const path = `${row.id}/${Date.now()}-${name}`;
        must(await sb.storage.from('receipts').upload(path, receipt, { contentType: receipt.type || 'application/octet-stream' }));
        if (row.receipt_path) await sb.storage.from('receipts').remove([row.receipt_path]);
        row = must(await sb.from('ledger_entries').update({ receipt_path: path, receipt_name: receiptName || name }).eq('id', row.id).select('*').single()) as LedgerEntry;
      }
      return { ...row, amount: Number(row.amount) };
    },
    async deleteLedger(id) {
      const row = must(await sb.from('ledger_entries').select('receipt_path').eq('id', id).single()) as { receipt_path: string | null };
      if (row.receipt_path) await sb.storage.from('receipts').remove([row.receipt_path]);
      must(await sb.from('ledger_entries').delete().eq('id', id));
    },
    async receiptUrl(path) {
      return must(await sb.storage.from('receipts').createSignedUrl(path, 600)).signedUrl;
    },
    async listBankLines() {
      const rows = must(await sb.from('bank_lines').select('id,posted_on,amount,description,fingerprint,entry_id').order('posted_on', { ascending: false }).limit(5000));
      return (rows as BankLine[]).map((r) => ({ ...r, amount: Number(r.amount) }));
    },
    async addBankLines(lines) {
      let added = 0;
      for (let i = 0; i < lines.length; i += 500) {
        const rows = must(await sb.from('bank_lines').upsert(lines.slice(i, i + 500), { onConflict: 'fingerprint', ignoreDuplicates: true }).select('id'));
        added += (rows as unknown[]).length;
      }
      return added;
    },
    async matchBankLine(lineId, entryId) {
      must(await sb.from('bank_lines').update({ entry_id: entryId }).eq('id', lineId));
    },
    async listOpeningBalances() {
      const rows = must(await sb.from('finance_years').select('year,opening_balance')) as { year: number; opening_balance: number }[];
      return Object.fromEntries(rows.map((r) => [r.year, Number(r.opening_balance)]));
    },
    async setOpeningBalance(year, amount) {
      if (amount === null) must(await sb.from('finance_years').delete().eq('year', year));
      else must(await sb.from('finance_years').upsert({ year, opening_balance: amount, updated_by: await uid(), updated_at: new Date().toISOString() }));
    },
    async markInvited(rosterId) {
      must(await sb.from('roster').update({ invited_at: new Date().toISOString() }).eq('id', rosterId));
    },
  };
}
