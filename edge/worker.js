// Front door for Foodtruck Apollo: the website and the API share one address, so the
// sign-in cookie is first-party. /api is forwarded to API_ORIGIN; everything else is the site.
//
// Two ways it is deployed:
//   assets mode: by wrangler, with the built site bundled (binding ASSETS).
//   bridge mode: through the Cloudflare API with no assets. Files are read from the KV
//                namespace SITE_KV, filled on first use from STATIC_ORIGIN/STATIC_REF.
//                Used by the Worker footruck-apollo and, as _worker.js, by the Pages project
//                foodtruckapollo.
// PREVIEW="1" asks search engines to stay away.
// One self-contained module: no imports, no build step.

const MAX_KV_BYTES = 20 * 1024 * 1024;
// The server's own limit is 4 MB and it names the exact reason; this only stops far larger bodies.
const MAX_API_BODY_BYTES = 4_500_000;

const TYPES = {
  html: "text/html",
  js: "text/javascript",
  mjs: "text/javascript",
  css: "text/css",
  json: "application/json",
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  txt: "text/plain",
  xml: "application/xml",
  woff: "font/woff",
  woff2: "font/woff2",
  map: "application/json",
  webmanifest: "application/manifest+json",
};
const TEXT_TYPES = new Set(["html", "js", "mjs", "css", "json", "svg", "txt", "xml", "map", "webmanifest"]);

// File list per STATIC_REF. A commit never changes, so this never goes stale.
const manifests = new Map();

function json(status, detail) {
  return new Response(JSON.stringify({ detail }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function text(status, message, headers = {}) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function httpsOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

// Read the whole body, up to a limit. Returns null when it is too large.
async function readBody(request, limit) {
  if (Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function proxy(request, env, url) {
  const origin = httpsOrigin(env.API_ORIGIN);
  if (!origin) {
    // Reads must look like a signed-out visitor: the app blocks the screen on any other failure.
    if (request.method === "GET" || request.method === "HEAD") {
      return json(401, "Sign in to load or change saved data");
    }
    return json(503, "Accounts and saving are not switched on yet. Please check back soon.");
  }

  const headers = new Headers(request.headers);
  headers.delete("host");
  // Overwritten, never appended to: a visitor must not be able to choose their own address.
  headers.delete("x-forwarded-for");
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) headers.set("X-Forwarded-For", ip);
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", url.protocol.slice(0, -1));

  const init = { method: request.method, headers, redirect: "manual" };
  if (request.body && request.method !== "GET" && request.method !== "HEAD") {
    // Sent whole, never streamed: the server refuses a body without a Content-Length.
    const body = await readBody(request, MAX_API_BODY_BYTES);
    if (body === null) return json(413, "That is too large to save");
    headers.delete("content-length"); // set again from the bytes actually read
    headers.delete("transfer-encoding");
    init.body = body;
  }

  try {
    return await fetch(origin + url.pathname + url.search, init);
  } catch {
    return json(502, "The server could not be reached. Please try again in a moment.");
  }
}

const fileUrl = (env, file) =>
  `${env.STATIC_ORIGIN.replace(/\/+$/, "")}/${env.STATIC_REF}/${file.split("/").map(encodeURIComponent).join("/")}`;

// KV is only a cache: if it fails, fall back to the origin.
const readKv = (env, key, type) => env.SITE_KV.get(key, { type }).catch(() => null);
const writeKv = (env, ctx, key, value) => ctx.waitUntil(env.SITE_KV.put(key, value).catch(() => {}));

async function loadManifest(env, ctx) {
  const ref = env.STATIC_REF;
  if (manifests.has(ref)) return manifests.get(ref);

  const key = `${ref}/asset-manifest.json`;
  let data = await readKv(env, key, "json");
  if (!data) {
    const response = await fetch(fileUrl(env, "asset-manifest.json"));
    if (!response.ok) throw new Error("manifest unavailable");
    data = await response.json();
    if (!Array.isArray(data.files)) throw new Error("manifest malformed");
    writeKv(env, ctx, key, JSON.stringify(data));
  }
  const files = new Set(data.files);
  manifests.set(ref, files);
  return files;
}

async function serveFromBridge(request, env, ctx, url) {
  if (!env.SITE_KV || !env.STATIC_ORIGIN || !env.STATIC_REF) {
    return text(503, "Site is not configured");
  }

  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return text(400, "Bad request");
  }
  if (path.includes("..") || path.includes("\\") || path.includes("\0")) {
    return text(400, "Bad request");
  }

  let file = path.slice(1);
  const isFile = /\.[^./]+$/.test(file);
  if (!isFile) file = "index.html"; // a page route of the single-page app

  let body;
  try {
    if (isFile && !(await loadManifest(env, ctx)).has(file)) return text(404, "Not found");

    const key = `${env.STATIC_REF}/${file}`;
    body = await readKv(env, key, "arrayBuffer");
    if (body === null) {
      const response = await fetch(fileUrl(env, file));
      if (!response.ok) throw new Error("file unavailable");
      body = await response.arrayBuffer();
      if (body.byteLength <= MAX_KV_BYTES) writeKv(env, ctx, key, body);
    }
  } catch {
    return text(502, "The site could not be loaded. Please try again in a moment.");
  }

  const extension = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  let type = Object.hasOwn(TYPES, extension) ? TYPES[extension] : "application/octet-stream";
  if (TEXT_TYPES.has(extension)) type += "; charset=utf-8";

  let cache = "public, max-age=3600";
  if (file.startsWith("assets/")) cache = "public, max-age=31536000, immutable";
  else if (file === "index.html") cache = "no-cache";

  return new Response(request.method === "HEAD" ? null : body, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(body.byteLength),
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return proxy(request, env, url);

  if (request.method !== "GET" && request.method !== "HEAD") {
    return text(405, "Method not allowed", { Allow: "GET, HEAD" });
  }
  // Cloudflare Pages always adds ASSETS, so STATIC_REF decides.
  if (env.ASSETS && !env.STATIC_REF) return env.ASSETS.fetch(request);
  return serveFromBridge(request, env, ctx, url);
}

export default {
  async fetch(request, env, ctx) {
    let response;
    try {
      response = await route(request, env, ctx);
    } catch {
      response = text(500, "Something went wrong. Please try again.");
    }
    if (env.PREVIEW !== "1") return response;
    const marked = new Response(response.body, response); // keeps every Set-Cookie
    marked.headers.set("X-Robots-Tag", "noindex, nofollow");
    return marked;
  },
};
