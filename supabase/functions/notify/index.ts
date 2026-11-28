// Retired: replaced by send-push. Kept as a stub because the old version read the dropped push_keys table.
Deno.serve(() => new Response(JSON.stringify({ error: "Moved to send-push" }), {
  status: 410, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
}));
