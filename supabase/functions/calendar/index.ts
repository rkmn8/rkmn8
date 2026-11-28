// Private calendar feed (.ics). Members subscribe once in Google / Apple / Outlook and new events show up
// automatically. The link carries a club token so outsiders can't read it; officers can reset the token.
// Deployed with verify_jwt = false (calendar apps can't sign in); the token check below is the gate.
import { createClient } from "npm:@supabase/supabase-js@2";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (d: Date) => {
  // all-day events are stored at local noon; format the Central-time date
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(d); // YYYY-MM-DD
  return p.replace(/-/g, "");
};
const fold = (line: string) => {
  const out: string[] = [];
  while (line.length > 74) { out.push(line.slice(0, 74)); line = " " + line.slice(74); }
  out.push(line);
  return out.join("\r\n");
};
const LABEL: Record<string, string> = {
  our_ride: "RKMN8 Annual Ride", meeting: "Chapter Meeting", chapter_ride: "Other Chapter Ride", other: "Club Event",
};

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: settings } = await admin.from("club_settings").select("calendar_token").single();
  if (!token || token !== settings?.calendar_token) return new Response("Not found", { status: 404 });

  const since = new Date(Date.now() - 365 * 86400_000).toISOString();
  const { data: events } = await admin.from("events").select("*").gte("starts_at", since).order("starts_at");

  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RKMN8//Club Calendar//EN", "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH", "X-WR-CALNAME:Red Knights MN 8", "X-WR-TIMEZONE:America/Chicago",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
  ];
  for (const e of events ?? []) {
    const start = new Date(e.starts_at);
    const end = e.ends_at ? new Date(e.ends_at) : new Date(start.getTime() + 2 * 3600_000);
    lines.push("BEGIN:VEVENT", `UID:${e.id}@rkmn8`, `DTSTAMP:${stamp(new Date(e.updated_at))}`);
    if (e.all_day) {
      const endDay = new Date((e.ends_at ? new Date(e.ends_at) : start).getTime() + 86400_000);
      lines.push(`DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(endDay)}`);
    } else {
      lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`, `CATEGORIES:${esc(LABEL[e.category] ?? "Club Event")}`);
    const loc = [e.location_name, e.address].filter(Boolean).join(", ");
    if (loc) lines.push(`LOCATION:${esc(loc)}`);
    if (e.details) lines.push(`DESCRIPTION:${esc(e.details)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "max-age=900" },
  });
});
