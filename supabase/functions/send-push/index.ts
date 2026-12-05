// Web Push for RKMN8 (free, no paid services). VAPID private key: Edge Function secret VAPID_PRIVATE_KEY.
//
// Alerts the app fires (server builds the text and picks who gets it):
//   { type: "headline", id }  officers only        -> all active members
//   { type: "event",    id }  officers only        -> all active members
//   { type: "chat",     id }  the post's author    -> active members who haven't muted chat;
//                                                  members tagged in it get "… tagged you" instead (even if muted)
//   { type: "signup" }        the pending member   -> all officers (once per person)
// Every alert is also saved to public.notifications (one row per recipient) for the in-app list.
// Direct send (officers only):
//   { target: "members" | "officers" | "member", member_id?, title, body, url? }
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_KEY = "BAuJ56Gb5rkjlxw07SJZn_cG9aAUARW0Il1GKwGzYq29mjZXAo7Hirtp2ZSNIx9qWIa2hm6nJ9eULvApW7ZpHqQ";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const who = (p: { full_name?: string; road_name?: string } | null) =>
  p?.road_name ? p.road_name : (p?.full_name || "A member");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!privateKey) return json({ error: "Push is not configured yet (missing VAPID_PRIVATE_KEY secret)" }, 503);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: auth } = await admin.auth.getUser(jwt);
  if (!auth?.user) return json({ error: "Not signed in" }, 401);
  const { data: me } = await admin.from("profiles")
    .select("id,role,status,full_name,road_name,signup_alert_sent_at").eq("id", auth.user.id).single();
  if (!me) return json({ error: "No profile" }, 403);
  const isOfficer = me.role === "officer" && me.status === "active";

  const body = await req.json().catch(() => ({}));
  let title = "RKMN8", text = "", url = "/", tag = "";
  let audience: "members" | "officers" | "member" = "members";
  let memberId: string | null = null;
  let exclude: string | null = me.id;   // don't buzz the sender
  let respectChatMute = false;
  let tagged: string[] = [];          // chat: members tagged in the post

  if (body.type === "headline") {
    if (!isOfficer) return json({ error: "Officers only" }, 403);
    const { data } = await admin.from("headlines").select("title,body").eq("id", body.id).single();
    if (!data) return json({ error: "Not found" }, 404);
    title = data.title; text = clip(data.body, 180); url = "/#headlines"; tag = `headline-${body.id}`;
  } else if (body.type === "event") {
    if (!isOfficer) return json({ error: "Officers only" }, 403);
    const { data } = await admin.from("events").select("title,starts_at,all_day,location_name").eq("id", body.id).single();
    if (!data) return json({ error: "Not found" }, 404);
    const when = new Date(data.starts_at).toLocaleString("en-US", {
      timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric",
      ...(data.all_day ? {} : { hour: "numeric", minute: "2-digit" }),
    });
    title = `New on the calendar: ${data.title}`;
    text = [when, data.location_name].filter(Boolean).join(" · ");
    url = `/#calendar/${body.id}`; tag = `event-${body.id}`;
  } else if (body.type === "chat") {
    const { data } = await admin.from("posts").select("body,parent_id,created_by,mentions").eq("id", body.id).single();
    if (!data) return json({ error: "Not found" }, 404);
    if (data.created_by !== me.id || me.status !== "active") return json({ error: "Not your post" }, 403);
    title = data.parent_id ? `${who(me)} replied in Chat` : `${who(me)} in Chat`;
    text = clip(data.body, 160); url = "/#feed"; tag = "chat"; respectChatMute = true;
    tagged = ((data.mentions ?? []) as string[]).filter((id) => id !== me.id);
  } else if (body.type === "signup") {
    if (me.status !== "pending") return json({ error: "Only for pending sign-ups" }, 403);
    if (me.signup_alert_sent_at) return json({ sent: 0, note: "already alerted" });
    await admin.from("profiles").update({ signup_alert_sent_at: new Date().toISOString() }).eq("id", me.id);
    audience = "officers";
    title = "New member waiting for approval";
    text = `New member waiting for approval: ${me.full_name || auth.user.email}`;
    url = "/#more/members"; tag = `signup-${me.id}`; exclude = null;
  } else if (body.target) {
    if (!isOfficer) return json({ error: "Officers only" }, 403);
    if (!["members", "officers", "member"].includes(body.target)) return json({ error: "Bad target" }, 400);
    audience = body.target; memberId = body.member_id ?? null;
    if (audience === "member" && !memberId) return json({ error: "member_id required" }, 400);
    title = clip(String(body.title ?? "RKMN8"), 90); text = clip(String(body.body ?? ""), 180);
    url = typeof body.url === "string" && body.url.startsWith("/") ? body.url : "/";
    exclude = null;
  } else return json({ error: "Unknown request" }, 400);

  webpush.setVapidDetails("mailto:mn8@redknightsmc.com", VAPID_PUBLIC_KEY, privateKey);
  let sent = 0;
  const dead: string[] = [];
  async function deliver(ids: string[], payload: string) {
    if (!ids.length) return;
    const p = JSON.parse(payload) as { title: string; body: string; url: string };
    await admin.from("notifications").insert(ids.map((user_id) => ({ user_id, title: p.title, body: p.body, url: p.url })));
    const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth").in("user_id", ids);
    await Promise.all((subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.endpoint);   // expired / unsubscribed device
      }
    }));
  }

  // Tagged members: their own alert, sent even if they've muted chat.
  if (tagged.length) {
    const { data: active } = await admin.from("profiles").select("id").eq("status", "active").in("id", tagged);
    tagged = (active ?? []).map((p) => p.id);
    await deliver(tagged, JSON.stringify({ title: `${who(me)} tagged you in Chat`, body: text, url, tag: `tag-${body.id}` }));
  }

  // Who receives it
  let q = admin.from("profiles").select("id").eq("status", "active");
  if (audience === "officers") q = q.eq("role", "officer");
  if (audience === "member") q = q.eq("id", memberId!);
  if (respectChatMute) q = q.eq("mute_chat", false);
  const { data: people } = await q;
  const ids = (people ?? []).map((p) => p.id).filter((id) => id !== exclude && !tagged.includes(id));
  await deliver(ids, JSON.stringify({ title, body: text, url, tag }));
  if (dead.length) await admin.from("push_subscriptions").delete().in("endpoint", dead);
  // Keep the in-app list to the last 60 days.
  await admin.from("notifications").delete().lt("created_at", new Date(Date.now() - 60 * 86400_000).toISOString());
  return json({ sent, removed: dead.length });
});
