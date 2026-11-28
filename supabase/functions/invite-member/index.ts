// Email invite for a roster member, sent from the club address via Supabase's SMTP. Officers only.
//   { roster_id } ->
//     no account yet          : auth.admin.inviteUserByEmail  ("Invite user" template, shows a 6-digit code)
//     account, never signed in: a fresh sign-in code (Magic Link template, 6-digit code)
//     already on the app      : nothing sent
// The account is created by the invite, and handle_new_user pre-approves it because the email is on the roster.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://rkmn8.netlify.app";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: auth } = await admin.auth.getUser(jwt);
  if (!auth?.user) return json({ error: "Not signed in" }, 401);
  const { data: me } = await admin.from("profiles").select("role,status").eq("id", auth.user.id).single();
  if (me?.role !== "officer" || me?.status !== "active") return json({ error: "Officers only" }, 403);

  const { roster_id } = await req.json().catch(() => ({}));
  const { data: r } = await admin.from("roster").select("id,email,active,first_name").eq("id", roster_id).single();
  if (!r) return json({ error: "Not on the roster" }, 404);
  if (!r.active) return json({ error: "That member is marked inactive" }, 400);
  const email = (r.email ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "No valid email on the roster for this member" }, 400);

  const { data: existing } = await admin.from("profiles").select("id,joined_at").eq("email", email).maybeSingle();
  let mode: "invite" | "code" | "already_member";
  if (!existing) {
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: SITE });
    if (error) return json({ error: `Email not sent: ${error.message}` }, 502);
    mode = "invite";
  } else if (!existing.joined_at) {
    const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    const { error } = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error) return json({ error: `Email not sent: ${error.message}` }, 502);
    mode = "code";
  } else {
    return json({ mode: "already_member" });
  }
  await admin.from("roster").update({ invited_at: new Date().toISOString() }).eq("id", r.id);
  return json({ mode });
});
