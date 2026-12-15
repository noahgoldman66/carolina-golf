// Supabase Edge Function: send-push
// Called by a Database Webhook on INSERT into public.push_queue and sends the row as a OneSignal push.
// Secrets (Supabase → Edge Functions → Secrets): ONESIGNAL_APP_ID, ONESIGNAL_REST_API_KEY, PUSH_WEBHOOK_SECRET.

type QueueRow = { id: string; target_player_id: string; title: string; message: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  // Only our Database Webhook may trigger pushes (it sends this header).
  const expected = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!expected || req.headers.get("x-push-webhook-secret") !== expected) return json({ error: "unauthorized" }, 401);

  const appId = Deno.env.get("ONESIGNAL_APP_ID");
  const apiKey = Deno.env.get("ONESIGNAL_REST_API_KEY");
  if (!appId || !apiKey) return json({ error: "OneSignal secrets are not set" }, 500);

  let payload: { type?: string; table?: string; record?: QueueRow };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (payload.type !== "INSERT" || payload.table !== "push_queue" || !payload.record) return json({ ok: true, ignored: true });

  const row = payload.record;
  const target = String(row.target_player_id ?? "").trim();
  if (!target || !row.title || !row.message) return json({ error: "row is missing target, title or message" }, 400);

  const notification: Record<string, unknown> = {
    app_id: appId,
    target_channel: "push",
    headings: { en: String(row.title).slice(0, 80) },
    contents: { en: String(row.message).slice(0, 300) },
    idempotency_key: row.id, // a retried webhook won't send the same push twice
  };
  // Exactly one targeting method per message.
  if (target === "ALL") notification.included_segments = ["Total Subscriptions"];
  else notification.include_aliases = { external_id: [target] };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch("https://api.onesignal.com/notifications", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Key ${apiKey}` },
      body: JSON.stringify(notification),
      signal: ctrl.signal,
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("OneSignal rejected push", res.status, JSON.stringify(out));
      return json({ ok: false, status: res.status, error: out }, 502);
    }
    // 200 with no id = nobody with that External ID has notifications turned on yet (not an error).
    return json({ ok: true, onesignal_id: out.id ?? null, errors: out.errors ?? null });
  } catch (e) {
    console.error("OneSignal request failed", e);
    return json({ ok: false, error: "OneSignal request failed" }, 502);
  } finally {
    clearTimeout(timer);
  }
});
