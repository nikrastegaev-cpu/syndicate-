const SUPABASE_HOST = "brtrtmszenajmdxzthgn.supabase.co";
const ALLOWED_ORIGIN = "https://nikrastegaev-cpu.github.io";
const ALLOWED_PREFIXES = [
  "/rest/v1/",
  "/auth/v1/",
  "/realtime/v1/",
  "/functions/v1/",
  "/storage/v1/",
  "/graphql/v1/"
];

function corsHeaders(origin, requestedHeaders = "") {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD",
    "Access-Control-Allow-Headers": requestedHeaders || "authorization, apikey, content-type, x-client-info, prefer, range",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (url.pathname === "/health") {
      return new Response("Syndicate API gateway is online", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response("Origin not allowed", { status: 403 });
    }

    if (!ALLOWED_PREFIXES.some(prefix => url.pathname.startsWith(prefix))) {
      return new Response("Path not allowed", { status: 404 });
    }

    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: corsHeaders(origin, request.headers.get("Access-Control-Request-Headers") || "")
      });
    }

    const upstreamUrl = new URL(request.url);
    upstreamUrl.protocol = "https:";
    upstreamUrl.hostname = SUPABASE_HOST;
    upstreamUrl.port = "";

    const upstreamRequest = new Request(upstreamUrl.toString(), request);
    const upstreamResponse = await fetch(upstreamRequest, { redirect: "manual" });

    // WebSocket upgrade responses must be returned untouched.
    if (upstreamResponse.status === 101 || request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      return upstreamResponse;
    }

    const headers = new Headers(upstreamResponse.headers);
    headers.set("Cache-Control", "no-store");
    if (origin === ALLOWED_ORIGIN) {
      for (const [key, value] of Object.entries(corsHeaders(origin))) {
        if (!headers.has(key) || key.toLowerCase() !== "vary") headers.set(key, value);
      }
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers
    });
  }
};
