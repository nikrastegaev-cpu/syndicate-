import express from "express";

const app = express();
const PORT = Number(process.env.PORT || 10000);
const SUPABASE = "https://brtrtmszenajmdxzthgn.supabase.co";
const ALLOWED_ORIGINS = new Set(["https://syndicatehub.ru", "https://www.syndicatehub.ru", "https://nikrastegaev-cpu.github.io"]);
const ALLOWED_PREFIXES = ["/rest/v1/", "/auth/v1/", "/storage/v1/", "/functions/v1/"];
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 900;
const clients = new Map();

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((req, res, next) => {
  const origin = req.headers.origin || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) return res.status(403).json({ error: "origin_not_allowed" });
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "apikey, authorization, content-type, x-client-info, prefer, range, accept-profile, content-profile, x-upsert, content-range, cache-control, if-match, x-requested-with");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "content-range, content-type, content-length, content-location, preference-applied, etag, location");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

app.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ ok: true, service: "syndicate-relay" });
});

app.use(express.raw({ type: "*/*", limit: "55mb" }));

app.all("*", async (req, res) => {
  if (!ALLOWED_METHODS.has(req.method)) return res.status(405).json({ error: "method_not_allowed" });
  const requestOrigin = req.headers.origin || "";
  const trustedOrigin = ALLOWED_ORIGINS.has(requestOrigin);
  const publicAttachmentRead = !requestOrigin && ["GET", "HEAD"].includes(req.method) && req.path.startsWith("/storage/v1/object/public/files/");
  if (!trustedOrigin && !publicAttachmentRead) return res.status(403).json({ error: "origin_not_allowed" });
  if (!ALLOWED_PREFIXES.some(prefix => req.path.startsWith(prefix))) return res.status(404).json({ error: "route_not_allowed" });

  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  let bucket = clients.get(ip);
  if (!bucket || now - bucket.start >= WINDOW_MS) {
    bucket = { start: now, count: 0 };
    clients.set(ip, bucket);
  }
  bucket.count++;
  if (bucket.count > MAX_REQUESTS) return res.status(429).set("Retry-After", "60").json({ error: "rate_limited" });
  if (clients.size > 5000) {
    for (const [key, value] of clients) if (now - value.start >= WINDOW_MS) clients.delete(key);
  }

  const target = new URL(req.originalUrl, SUPABASE);
  const headers = new Headers();
  for (const key of [
    "apikey", "authorization", "content-type", "accept", "accept-profile",
    "content-profile", "prefer", "range", "x-client-info", "x-upsert",
    "content-range", "cache-control", "if-match"
  ]) {
    const value = req.headers[key];
    if (value) headers.set(key, value);
  }

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
      redirect: "manual",
      signal: AbortSignal.timeout(25000)
    });
    res.status(upstream.status);
    for (const key of [
      "content-type", "content-range", "cache-control", "content-location",
      "preference-applied", "accept-ranges", "etag", "location"
    ]) {
      const value = upstream.headers.get(key);
      if (value) res.setHeader(key, value);
    }
    res.set("Cache-Control", "no-store");
    if (req.method === "HEAD" || upstream.status === 204 || upstream.status === 304) return res.end();
    return res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    console.error("Supabase upstream request failed:", error?.message || error);
    return res.status(502).set("Cache-Control", "no-store").json({ error: "upstream_unavailable" });
  }
});

app.listen(PORT, "0.0.0.0", () => console.log("Syndicate relay listening on " + PORT));
