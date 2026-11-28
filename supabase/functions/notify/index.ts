// Push notifications for RKMN8.
//   { action: "public-key" }           → returns the public key phones subscribe with (any signed-in user)
//   { type: "headline" | "event", id } → sends a notification to every active member (officers only)
// The web-push key pair is generated here on first use and kept in public.push_keys, a table with RLS on and
// no policies, so only this function (service role) can read the private key.
import webpush from "npm:web-push@3.6.7";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function keys(admin: SupabaseClient) {
  const { data } = await admin.from("push_keys").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  await admin.from("push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, {
    onConflict: "id", ignoreDuplicates: true,
  });
  const { data: saved } = await admin.from("push_keys").select("public_key,private_key").eq("id", 1).single();
  return saved!;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: userData } = await admin.auth.getUser(jwt);
  if (!userData?.user) return json({ error: "Not signed in" }, 401);

  const body = await req.json().catch(() => ({}));
  const k = await keys(admin);
  if (body.action === "public-key") return json({ publicKey: k.public_key });

  const { data: me } = await admin.from("profiles").select("role,status").eq("id", userData.user.id).single();
  if (me?.role !== "officer" || me?.status !== "active") return json({ error: "Officers only" }, 403);

  const { type, id } = body;
  let title = "RKMN8", text = "", tag = "", path = "/";
  if (type === "headline") {
    const { data } = await admin.from("headlines").select("title,body").eq("id", id).single();
    if (!data) return json({ error: "Not found" }, 404);
    title = data.title; text = data.body.slice(0, 180); tag = `headline-${id}`; path = "/#headlines";
  } else if (type === "event") {
    const { data } = await admin.from("events").select("title,starts_at,all_day,location_name").eq("id", id).single();
    if (!data) return json({ error: "Not found" }, 404);
    const when = new Date(data.starts_at).toLocaleString("en-US", {
      timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric",
      ...(data.all_day ? {} : { hour: "numeric", minute: "2-digit" }),
    });
    title = `New on the calendar: ${data.title}`;
    text = [when, data.location_name].filter(Boolean).join(" · ");
    tag = `event-${id}`; path = `/#calendar/${id}`;
  } else return json({ error: "Unknown type" }, 400);

  webpush.setVapidDetails("mailto:mn8@redknightsmc.com", k.public_key, k.private_key);

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("endpoint,p256dh,auth,profiles!inner(status)")
    .eq("profiles.status", "active");

  const payload = JSON.stringify({ title, body: text, tag, url: path });
  let sent = 0;
  const dead: string[] = [];
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.endpoint);
    }
  }));
  if (dead.length) await admin.from("push_subscriptions").delete().in("endpoint", dead);
  return json({ sent, removed: dead.length });
});
