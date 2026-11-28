import { createClient } from '@supabase/supabase-js';
import type { Api } from './api';
import type { Profile } from './types';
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
      must(await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' }));
    },
    async signOut() {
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
      const { full_name, road_name, phone, show_phone, show_email } = patch;
      must(await sb.from('profiles').update({ full_name, road_name, phone, show_phone, show_email }).eq('id', id!));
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
    async createPost(body, parentId) {
      must(await sb.from('posts').insert({ body, parent_id: parentId, created_by: await uid() }));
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

    async listDocs() {
      const rows = must(await sb.from('documents').select('*').order('title'));
      const urls = await signed('docs', rows.map((r: any) => r.storage_path));
      return rows.map(({ storage_path, ...r }: any) => ({ ...r, url: urls.get(storage_path) ?? '' }));
    },
    async uploadDoc(title, file) {
      const path = `club/${Date.now()}.${ext(file)}`;
      must(await sb.storage.from('docs').upload(path, file, { contentType: file.type || 'application/pdf' }));
      must(await sb.from('documents').insert({ title, storage_path: path }));
    },
    async deleteDoc(id) {
      const row = must(await sb.from('documents').select('storage_path').eq('id', id).single());
      await sb.storage.from('docs').remove([row.storage_path]);
      must(await sb.from('documents').delete().eq('id', id));
    },

    async pushPublicKey() {
      const { data, error } = await sb.functions.invoke('notify', { body: { action: 'public-key' } });
      if (error || !data?.publicKey) throw new Error('Notifications are not available right now');
      return data.publicKey as string;
    },
    async savePushSubscription(sub) {
      const j = sub.toJSON();
      must(
        await sb.from('push_subscriptions').upsert({
          endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth, user_id: await uid(),
        }),
      );
    },
    async notify(type, id) {
      const { error } = await sb.functions.invoke('notify', { body: { type, id } });
      if (error) throw new Error(error.message);
    },
  };
}
