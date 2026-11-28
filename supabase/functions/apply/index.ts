// Public membership application (no account needed). The prospect's personal link carries a secret token.
//   { action: "load",   token }                                   -> club info, form, prefill
//   { action: "submit", token, answers, signed_name, signature, agree } -> stores the signed application
// Deployed with verify_jwt = false: the token is the gate. Only this function touches the tables (service role).
import webpush from "npm:web-push@3.6.7";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_KEY = "BAuJ56Gb5rkjlxw07SJZn_cG9aAUARW0Il1GKwGzYq29mjZXAo7Hirtp2ZSNIx9qWIa2hm6nJ9eULvApW7ZpHqQ";
const LINK_DAYS = 60;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Field = { key: string; label: string; type: string; required?: boolean; enabled?: boolean; showIf?: { key: string; equals: string }; maxlength?: number };
type Config = { sections: { id: string; title: string; fields: Field[] }[]; membership_types: { name: string; enabled: boolean }[]; contact_titles?: string[]; [k: string]: unknown };

const visible = (f: Field, a: Record<string, string>) => f.enabled !== false && (!f.showIf || a[f.showIf.key] === f.showIf.equals);
const isUuid = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

async function contacts(admin: SupabaseClient, titles: string[]) {
  const { data: seats } = await admin.from("officer_seats").select("title,sort_order,profile_id").in("title", titles).not("profile_id", "is", null).order("sort_order");
  const out = [];
  for (const s of seats ?? []) {
    const { data: p } = await admin.from("profiles").select("full_name,phone,email,show_phone,show_email").eq("id", s.profile_id).single();
    const { data: r } = await admin.from("roster").select("first_name,last_name,phone,email").eq("profile_id", s.profile_id).maybeSingle();
    out.push({
      title: s.title,
      name: r ? `${r.first_name} ${r.last_name}` : p?.full_name ?? "",
      phone: p?.show_phone === false ? null : (r?.phone || p?.phone || null),
      email: p?.show_email === false ? null : (r?.email || p?.email || null),
    });
  }
  return out;
}

async function alertOfficers(admin: SupabaseClient, name: string) {
  const key = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!key) return;
  const { data: officers } = await admin.from("profiles").select("id").eq("status", "active").eq("role", "officer");
  const ids = (officers ?? []).map((o) => o.id);
  if (!ids.length) return;
  const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth").in("user_id", ids);
  webpush.setVapidDetails("mailto:mn8@redknightsmc.com", VAPID_PUBLIC_KEY, key);
  const payload = JSON.stringify({ title: "New membership application", body: `${name} sent in an application`, url: "/#more/applications", tag: "application" });
  const dead: string[] = [];
  await Promise.all((subs ?? []).map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 }); }
    catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) dead.push(s.endpoint); }
  }));
  if (dead.length) await admin.from("push_subscriptions").delete().in("endpoint", dead);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Not found" }, 404);
  const raw = await req.text();
  if (raw.length > 600_000) return json({ error: "That's too large to send" }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: "Bad request" }, 400); }
  if (!isUuid(body.token)) return json({ error: "This link isn't valid. Ask the member who sent it for a new one." }, 404);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: pr } = await admin.from("prospects").select("*").eq("token", body.token).maybeSingle();
  if (!pr || pr.status === "withdrawn") return json({ error: "This link isn't valid. Ask the member who sent it for a new one." }, 404);
  const expired = Date.now() - new Date(pr.invited_at).getTime() > LINK_DAYS * 86400_000;

  const { data: settings } = await admin.from("application_settings").select("config,updated_at").eq("id", 1).single();
  const config = settings!.config as Config;

  if (body.action === "load") {
    return json({
      status: pr.status, expired,
      config, form_version: settings!.updated_at,
      contacts: await contacts(admin, config.contact_titles ?? ["President", "Vice-President"]),
      prefill: { first_name: pr.first_name, last_name: pr.last_name, cell_phone: pr.phone ?? "", email: pr.email ?? "" },
    });
  }

  if (body.action !== "submit") return json({ error: "Bad request" }, 400);
  if (pr.status !== "invited") return json({ error: "We already have your application. Thank you!" }, 409);
  if (expired) return json({ error: "This link has expired. Ask the member who sent it for a new one." }, 410);

  // Validate against the form exactly as configured now.
  const input = (body.answers ?? {}) as Record<string, unknown>;
  const answers: Record<string, string> = {};
  const all = config.sections.flatMap((s) => s.fields);
  for (const f of all) {
    const v = input[f.key];
    if (typeof v === "string" || typeof v === "number") answers[f.key] = String(v).trim().slice(0, f.type === "textarea" ? 2000 : 300);
  }
  const missing = all.filter((f) => visible(f, answers) && f.required && !answers[f.key]).map((f) => f.label);
  if (missing.length) return json({ error: `Please fill in: ${missing.join(", ")}` }, 422);
  for (const f of all) if (!visible(f, answers)) delete answers[f.key];   // drop hidden answers
  if (answers.membership_type && !config.membership_types.some((t) => t.enabled && t.name === answers.membership_type)) {
    return json({ error: "Please choose a membership type" }, 422);
  }
  if (answers.email && !/^\S+@\S+\.\S+$/.test(answers.email)) return json({ error: "That email doesn't look right" }, 422);
  const signedName = String(body.signed_name ?? "").trim().slice(0, 120);
  if (!signedName) return json({ error: "Please type your full name to sign" }, 422);
  if (body.agree !== true) return json({ error: "Please check the box to accept the bylaws and SOGs" }, 422);
  const sig = String(body.signature ?? "");
  const m = sig.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!m || m[1].length < 800) return json({ error: "Please sign with your finger in the signature box" }, 422);

  // Store the signature privately, then the application (snapshot of the form as signed).
  const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
  const path = `${pr.id}/signature.png`;
  const up = await admin.storage.from("applications").upload(path, bytes, { contentType: "image/png", upsert: true });
  if (up.error) return json({ error: "Couldn't save your signature. Please try again." }, 500);

  const contactList = await contacts(admin, config.contact_titles ?? ["President", "Vice-President"]);
  const { error: insErr } = await admin.from("applications").insert({
    prospect_id: pr.id, answers, signature_path: path, signed_name: signedName,
    form_snapshot: { config, form_version: settings!.updated_at, contacts: contactList },
    user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
    ip: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64),
  });
  if (insErr) return json({ error: insErr.code === "23505" ? "We already have your application. Thank you!" : "Couldn't save. Please try again." }, insErr.code === "23505" ? 409 : 500);

  // Keep the prospect record up to date from the form.
  await admin.from("prospects").update({
    status: "submitted", submitted_at: new Date().toISOString(),
    first_name: answers.first_name || pr.first_name, last_name: answers.last_name || pr.last_name,
    phone: answers.cell_phone || pr.phone, email: answers.email?.toLowerCase() || pr.email,
    membership_type: answers.membership_type || pr.membership_type,
  }).eq("id", pr.id);

  await alertOfficers(admin, `${answers.first_name ?? ""} ${answers.last_name ?? ""}`.trim() || "Someone").catch(() => {});
  return json({ ok: true });
});
