// Phone alerts for flagged kid chats (Web Push, 30 Nov 2026). The push has NO body: nothing a child typed, and no name, ever leaves here.
// The phone's service worker (alerts-sw.js) shows a fixed "please look" message. Phones are listed in al_push_subs, added only from the Leader screen.
// No Deno-only APIs, so the same file is tested in Node (tools/helper-safety/).

/** Public half of the key pair (also in index.html). The private half is the VAPID_PRIVATE_KEY secret. */
export const VAPID_PUBLIC_KEY = "BHxaaqZtuQNIMOaHWz9PK8hRd9xV8Kc5uMPnown7JJFvVS9Na98Aj8XeYI6QcVIi3nfVEd_naHnzu3nlOa-N2VI";
const SUBJECT = "https://ms-bee-create.github.io/Homeschool/";
/** At most one buzz per phone in this time, so a run of flagged messages is one alert. */
export const ALERT_GAP_MS = 2 * 60 * 1000;
/** Only the real push services are ever called. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];

export function pushHostOk(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch (_e) { return false; }
}

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));

export async function vapidHeader(endpoint: string, privateKey: string, now: Date = new Date(), publicKey: string = VAPID_PUBLIC_KEY): Promise<string> {
  const pub = unb64u(publicKey);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: privateKey.trim(), x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)) },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: new URL(endpoint).origin, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: SUBJECT });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head));
  return `vapid t=${head}.${b64u(new Uint8Array(sig))}, k=${publicKey}`;
}

/** Best-effort, never throws. Returns how many phones the push service accepted. `force` skips the gap (the Leader's test button). */
export async function sendAlerts(admin: any, householdId: string, privateKey: string | undefined, force = false, fetchFn: typeof fetch = fetch, now: Date = new Date(), publicKey: string = VAPID_PUBLIC_KEY): Promise<number> {
  if (!admin || !privateKey) { console.error("phone alert skipped: not set up (service-role key or VAPID_PRIVATE_KEY missing)"); return 0; }
  let sent = 0;
  try {
    const found = await admin.from("al_push_subs").select("id,endpoint,last_alert_at").eq("household_id", householdId).limit(10);
    if (found?.error) { console.error("phone alert: could not read phones", found.error.message ?? found.error); return 0; }
    for (const s of found?.data ?? []) {
      try {
        if (!pushHostOk(s.endpoint)) continue;
        if (!force && s.last_alert_at && now.getTime() - new Date(s.last_alert_at).getTime() < ALERT_GAP_MS) continue;
        const res = await fetchFn(s.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", Authorization: await vapidHeader(s.endpoint, privateKey, now, publicKey) } });
        if (res.status === 404 || res.status === 410) { await admin.from("al_push_subs").delete().eq("id", s.id); continue; }
        if (!res.ok) { console.error("phone alert HTTP", res.status); continue; }
        sent++;
        if (!force) await admin.from("al_push_subs").update({ last_alert_at: now.toISOString() }).eq("id", s.id);
      } catch (e) { console.error("phone alert failed", String(e)); }
    }
  } catch (e) { console.error("phone alert error", String(e)); }
  return sent;
}

/** Runs after the child already has the reply, when the platform allows it. */
export async function later(p: Promise<unknown>): Promise<void> {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p); else await p;
}
