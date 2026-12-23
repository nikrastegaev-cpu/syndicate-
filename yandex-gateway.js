// Syndicate -> Supabase HTTP gateway for Yandex Cloud Functions (Node.js 22).
// This is a fixed-destination proxy, NOT an open proxy. Never add a service_role key here.

const SUPABASE_ORIGIN = "https://brtrtmszenajmdxzthgn.supabase.co";
const ALLOWED_ORIGIN = "https://nikrastegaev-cpu.github.io";
const ALLOWED_PREFIXES = [
  "/rest/v1/",
  "/auth/v1/",
  "/storage/v1/",
  "/functions/v1/",
  "/graphql/v1/"
];

const ALLOWED_REQUEST_HEADERS = [
  "accept",
  "accept-profile",
  "content-type",
  "content-profile",
  "prefer",
  "range",
  "if-match",
  "if-none-match",
  "cache-control",
  "x-client-info",
  "x-upsert",
  "x-requested-with",
  "apikey"
];

const ALLOWED_RESPONSE_HEADERS = [
  "content-type",
  "content-range",
  "accept-ranges",
  "content-disposition",
  "cache-control",
  "etag",
  "last-modified",
  "location",
  "preference-applied",
  "content-profile",
  "x-total-count"
];

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD",
    "Access-Control-Allow-Headers": ALLOWED_REQUEST_HEADERS.join(", "),
    "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges, Content-Disposition, ETag, X-Total-Count",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function reply(statusCode, body, origin = ALLOWED_ORIGIN, extra = {}) {
  return {
    statusCode,
    headers: {
      ...cors(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra
    },
    isBase64Encoded: false,
    body: typeof body === "string" ? body : JSON.stringify(body)
  };
}

function makeQuery(event) {
  const params = event.multiValueQueryStringParameters || event.queryStringParameters || {};
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const item of value) out.append(key, String(item));
    } else if (value !== undefined && value !== null) {
      out.append(key, String(value));
    }
  }
  return out.toString();
}

exports.handler = async function (event) {
  const headers = Object.fromEntries(
    Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  const origin = headers.origin || "";

  if (origin && origin !== ALLOWED_ORIGIN) {
    return reply(403, { error: "Origin not allowed" });
  }

  const method = String(event.httpMethod || "GET").toUpperCase();
  if (method === "OPTIONS") {
    return {
      statusCode: 204,
      headers: cors(ALLOWED_ORIGIN),
      body: "",
      isBase64Encoded: false
    };
  }

  const path = event.path || event.rawPath || "/";
  if (!ALLOWED_PREFIXES.some(prefix => path.startsWith(prefix))) {
    return reply(404, { error: "Path not allowed" });
  }

  const query = makeQuery(event);
  const target = SUPABASE_ORIGIN + path + (query ? "?" + query : "");

  try {
    const upstreamHeaders = new Headers();
    for (const name of ALLOWED_REQUEST_HEADERS) {
      if (headers[name]) upstreamHeaders.set(name, headers[name]);
    }

    // Yandex Cloud Functions removes the Authorization request header before
    // invoking the handler. This app uses the public anon/publishable key,
    // so restore the standard Supabase anon bearer from the apikey header.
    // No service_role or secret key is used.
    if (!upstreamHeaders.has("authorization") && upstreamHeaders.has("apikey")) {
      upstreamHeaders.set("authorization", "Bearer " + upstreamHeaders.get("apikey"));
    }

    const init = { method, headers: upstreamHeaders, redirect: "manual" };
    if (!["GET", "HEAD"].includes(method) && event.body != null) {
      init.body = event.isBase64Encoded
        ? Buffer.from(event.body, "base64")
        : event.body;
    }

    const upstream = await fetch(target, init);
    const responseHeaders = {};
    for (const name of ALLOWED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value !== null) responseHeaders[name] = value;
    }

    const bytes = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get("content-type") || "";
    const isText = /^(text\/|application\/(json|javascript|xml|graphql)|image\/svg\+xml)/i.test(contentType);

    return {
      statusCode: upstream.status,
      headers: {
        ...cors(ALLOWED_ORIGIN),
        "Cache-Control": "no-store",
        ...responseHeaders
      },
      isBase64Encoded: !isText && bytes.length > 0,
      body: isText ? bytes.toString("utf8") : bytes.toString("base64")
    };
  } catch (error) {
    return reply(502, {
      error: "Supabase upstream unavailable",
      message: String(error && error.message || error).slice(0, 240)
    });
  }
};
