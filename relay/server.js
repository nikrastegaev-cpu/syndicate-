import express from "express";

const app = express();
const PORT = Number(process.env.PORT || 10000);
const SUPABASE = "https://brtrtmszenajmdxzthgn.supabase.co";
const ALLOWED_ORIGINS = new Set([
  "https://nikrastegaev-cpu.github.io"
]);
const ALLOWED_PREFIXES = [
  "/rest/v1/",
  "/auth/v1/",
  "/storage/v1/",
  "/functions/v1/"
];

app.disable("x-powered-by");
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "apikey, authorization, content-type, x-client-info, prefer, range, accept-profile, content-profile, x-upsert");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "content-range, content-type, content-length, location");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

app.get("/healthz", (_req, res) => res.json({ ok: true, service: "syndicate-relay" }));

app.use(express.raw({ type: "*/*", limit: "20mb" }));

app.all("*", async (req, res) => {
  if (!["GET", "POST", "PATCH", "DELETE", "HEAD"].includes(req.method)) {
    return res.status(405).json({ error: "method_not_allowed" });
  }
  if (!ALLOWED_PREFIXES.some(prefix => req.path.startsWith(prefix))) {
    return res.status(404).json({ error: "route_not_allowed" });
  }
  const origin = req.headers.origin;
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return res.status(403).json({ error: "origin_not_allowed" });
  }

  const target = new URL(req.originalUrl, SUPABASE);
  const headers = new Headers();
  for (const key of ["apikey", "authorization", "content-type", "accept", "accept-profile", "content-profile", "prefer", "range", "x-client-info", "x-upsert"]) {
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
    for (const key of ["content-type", "content-range", "content-length", "cache-control", "content-location", "preference-applied", "accept-ranges", "etag"]) {
      const value = upstream.headers.get(key);
      if (value) res.setHeader(key, value);
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    return res.end(body);
  } catch {
    return res.status(502).json({ error: "upstream_unavailable" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Syndicate relay listening on " + PORT);
});
