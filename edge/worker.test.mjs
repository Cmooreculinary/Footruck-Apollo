import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

const API = "https://api.example.test";
const STATIC = "https://static.example.test/repo";
const FILES = {
  "index.html": "<!doctype html><title>Apollo</title>",
  "assets/app.js": "console.log(1)",
  "assets/app.css": "body{}",
  "trucks/a.webp": "webp-bytes",
  "robots.txt": "User-agent: *",
};

const realFetch = globalThis.fetch;
let calls;
let ref = 0;

// The origin serves everything as text/plain, as raw.githubusercontent.com does.
function staticOrigin(url) {
  const file = decodeURIComponent(new URL(url).pathname.split("/").slice(3).join("/"));
  const body =
    file === "asset-manifest.json" ? JSON.stringify({ files: Object.keys(FILES) }) : FILES[file];
  return new Response(body ?? "missing", {
    status: body === undefined ? 404 : 200,
    headers: { "Content-Type": "text/plain" },
  });
}

let upstream;
beforeEach(() => {
  calls = [];
  upstream = staticOrigin;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return upstream(String(url), init);
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function fakeKv() {
  const store = new Map();
  return {
    store,
    async get(key, options) {
      if (!store.has(key)) return null;
      const value = store.get(key);
      if (options?.type === "json") return JSON.parse(value);
      if (options?.type === "arrayBuffer") return new Response(value).arrayBuffer();
      return value;
    },
    async put(key, value) {
      store.set(key, value);
    },
  };
}

// A new ref each time, so the module's manifest cache starts empty.
const bridge = (extra = {}) => ({
  SITE_KV: fakeKv(),
  STATIC_ORIGIN: STATIC,
  STATIC_REF: `sha${++ref}`,
  ...extra,
});

async function send(env, path, init) {
  const pending = [];
  const ctx = { waitUntil: (promise) => pending.push(promise) };
  const response = await worker.fetch(new Request(`https://door.example.test${path}`, init), env, ctx);
  await Promise.all(pending);
  return response;
}

test("until API_ORIGIN is https, reads look signed out and writes answer 503", async () => {
  const off = "Accounts and saving are not switched on yet. Please check back soon.";
  const expected = [
    ["GET", 401, "Sign in to load or change saved data"],
    ["HEAD", 401, "Sign in to load or change saved data"],
    ["POST", 503, off],
    ["PUT", 503, off],
    ["DELETE", 503, off],
  ];
  for (const API_ORIGIN of [undefined, "", "http://api.example.test", "nonsense"]) {
    for (const path of ["/api", "/api/auth/me"]) {
      for (const [method, status, detail] of expected) {
        const response = await send({ API_ORIGIN }, path, { method });
        assert.equal(response.status, status);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.equal((await response.json()).detail, detail);
      }
    }
  }
  assert.equal(calls.length, 0);
});

test("API proxy forwards the request and keeps every Set-Cookie", async () => {
  let seen;
  upstream = async (url, init) => {
    seen = { url, init, body: await new Response(init.body).text() };
    const headers = new Headers();
    headers.append("Set-Cookie", "session_token=a; Path=/; HttpOnly");
    headers.append("Set-Cookie", "other=b; Path=/");
    return new Response("made", { status: 201, headers });
  };
  const response = await send({ API_ORIGIN: `${API}/` }, "/api/auth/login?next=%2Fa&x=1", {
    method: "POST",
    body: '{"email":"a@b.c"}',
    headers: {
      Cookie: "session_token=old",
      Origin: "https://door.example.test",
      Host: "door.example.test",
      "CF-Connecting-IP": "203.0.113.7",
      "X-Forwarded-For": "1.2.3.4",
    },
  });

  assert.equal(seen.url, `${API}/api/auth/login?next=%2Fa&x=1`);
  assert.equal(seen.init.method, "POST");
  assert.equal(seen.init.redirect, "manual");
  assert.equal(seen.body, '{"email":"a@b.c"}');
  const headers = seen.init.headers;
  assert.equal(headers.get("cookie"), "session_token=old");
  assert.equal(headers.get("origin"), "https://door.example.test");
  assert.equal(headers.get("host"), null);
  assert.equal(headers.get("x-forwarded-for"), "203.0.113.7");
  assert.equal(headers.get("x-forwarded-host"), "door.example.test");
  assert.equal(headers.get("x-forwarded-proto"), "https");
  assert.equal(response.status, 201);
  assert.equal(await response.text(), "made");
  assert.deepEqual(response.headers.getSetCookie(), [
    "session_token=a; Path=/; HttpOnly",
    "other=b; Path=/",
  ]);
  assert.equal(response.headers.get("x-robots-tag"), null);

  const preview = await send({ API_ORIGIN: API, PREVIEW: "1" }, "/api/x", { method: "POST", body: "1" });
  assert.equal(preview.headers.getSetCookie().length, 2);
  assert.equal(preview.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("API upstream failure is a 502", async () => {
  upstream = () => {
    throw new TypeError("network down");
  };
  const response = await send({ API_ORIGIN: API }, "/api/");
  assert.equal(response.status, 502);
  assert.equal(
    (await response.json()).detail,
    "The server could not be reached. Please try again in a moment.",
  );
});

test("page routes serve index.html as HTML", async () => {
  const env = bridge();
  for (const path of ["/", "/paint-shop", "/a/b/", "/apiary"]) {
    const response = await send(env, path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(response.headers.get("cache-control"), "no-cache");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(await response.text(), FILES["index.html"]);
  }
});

test("a KV miss calls the origin once and stores; a KV hit does not call it", async () => {
  const env = bridge();
  await env.SITE_KV.put(
    `${env.STATIC_REF}/asset-manifest.json`,
    JSON.stringify({ files: Object.keys(FILES) }),
  );
  await send(env, "/assets/app.js");
  assert.deepEqual(calls.map((c) => c.url), [`${STATIC}/${env.STATIC_REF}/assets/app.js`]);
  assert.ok(env.SITE_KV.store.has(`${env.STATIC_REF}/assets/app.js`));

  const again = await send(env, "/assets/app.js");
  assert.equal(await again.text(), FILES["assets/app.js"]);
  assert.equal(calls.length, 1);
});

test("an unknown file is a 404 and never reaches the origin", async () => {
  const env = bridge();
  await send(env, "/robots.txt"); // loads the manifest
  assert.ok(env.SITE_KV.store.has(`${env.STATIC_REF}/asset-manifest.json`));
  calls = [];
  for (const path of ["/assets/nope.js", "/wp-login.php", "/.env"]) {
    assert.equal((await send(env, path)).status, 404);
  }
  assert.equal(calls.length, 0);
});

test("traversal, backslash, NUL and undecodable paths are a 400", async () => {
  const env = bridge();
  for (const path of ["/..%2f..%2fsecret", "/a%2F..%2Fb.js", "/a%5Cb", "/a%00.js", "/%E0%A4%A"]) {
    assert.equal((await send(env, path)).status, 400, path);
  }
  assert.equal(calls.length, 0);
});

test("content type and caching come from the file name", async () => {
  const env = bridge();
  const expected = [
    ["/assets/app.js", "text/javascript; charset=utf-8", "public, max-age=31536000, immutable"],
    ["/assets/app.css", "text/css; charset=utf-8", "public, max-age=31536000, immutable"],
    ["/trucks/a.webp", "image/webp", "public, max-age=3600"],
    ["/robots.txt", "text/plain; charset=utf-8", "public, max-age=3600"],
    ["/index.html", "text/html; charset=utf-8", "no-cache"],
  ];
  for (const [path, type, cache] of expected) {
    const response = await send(env, path);
    assert.equal(response.headers.get("content-type"), type, path);
    assert.equal(response.headers.get("cache-control"), cache, path);
  }
});

test("HEAD has headers and no body", async () => {
  const response = await send(bridge(), "/assets/app.js", { method: "HEAD" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-length"), String(FILES["assets/app.js"].length));
  assert.equal(await response.text(), "");
});

test("only GET and HEAD reach the site", async () => {
  for (const env of [bridge(), { ASSETS: { fetch: () => assert.fail("not for POST") } }]) {
    const response = await send(env, "/paint-shop", { method: "POST", body: "x" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD");
  }
});

test("origin failure is a 502 and nothing is stored", async () => {
  upstream = () => new Response("no", { status: 500 });
  const env = bridge();
  const response = await send(env, "/");
  assert.equal(response.status, 502);
  assert.match(response.headers.get("content-type"), /^text\/plain/);
  assert.equal(env.SITE_KV.store.size, 0);
});

test("missing bridge bindings are a 503", async () => {
  for (const missing of ["SITE_KV", "STATIC_ORIGIN", "STATIC_REF"]) {
    const response = await send(bridge({ [missing]: undefined }), "/");
    assert.equal(response.status, 503);
    assert.equal(await response.text(), "Site is not configured");
  }
});

test("assets mode hands the request to ASSETS", async () => {
  let asked;
  const env = {
    ASSETS: {
      fetch: async (request) => {
        asked = request.url;
        return new Response("from assets");
      },
    },
  };
  const response = await send(env, "/paint-shop");
  assert.equal(await response.text(), "from assets");
  assert.equal(asked, "https://door.example.test/paint-shop");
  assert.equal(calls.length, 0);
});

test("on Pages, where ASSETS always exists, STATIC_REF wins", async () => {
  const env = bridge({ ASSETS: { fetch: () => assert.fail("must read the published build") } });
  assert.equal(await (await send(env, "/paint-shop")).text(), FILES["index.html"]);
});

test("PREVIEW adds noindex to site, API and error responses", async () => {
  const assets = { fetch: async () => new Response("ok") };
  const responses = [
    await send(bridge({ PREVIEW: "1" }), "/"),
    await send({ PREVIEW: "1", ASSETS: assets }, "/"),
    await send({ PREVIEW: "1" }, "/api/x"),
    await send(bridge({ PREVIEW: "1" }), "/nope.js"),
    await send(bridge({ PREVIEW: "1" }), "/", { method: "DELETE" }),
    await send({ PREVIEW: "1" }, "/"),
  ];
  for (const response of responses) {
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  }
});

test("API proxy sends the body whole and refuses one that is too large", async () => {
  let seen;
  upstream = async (url, init) => {
    seen = init;
    return new Response("ok");
  };
  const ok = await send({ API_ORIGIN: API }, "/api/recipes", {
    method: "POST",
    body: "x".repeat(1000),
    headers: { "Content-Length": "1000", "Transfer-Encoding": "chunked" },
  });
  assert.equal(ok.status, 200);
  assert.ok(seen.body instanceof Uint8Array, "a whole body, not a stream");
  assert.equal(seen.body.byteLength, 1000);
  assert.equal(seen.headers.get("content-length"), null);
  assert.equal(seen.headers.get("transfer-encoding"), null);

  calls = [];
  const declared = await send({ API_ORIGIN: API }, "/api/recipes", {
    method: "POST",
    body: "x",
    headers: { "Content-Length": "99999999" },
  });
  const actual = await send({ API_ORIGIN: API }, "/api/recipes", { method: "POST", body: "x".repeat(4_600_000) });
  for (const response of [declared, actual]) {
    assert.equal(response.status, 413);
    assert.equal((await response.json()).detail, "That is too large to save");
  }
  assert.equal(calls.length, 0, "an oversized body never reaches the server");

  const empty = await send({ API_ORIGIN: API }, "/api/auth/logout", { method: "POST" });
  assert.equal(empty.status, 200);
  assert.equal(seen.body, undefined);
});

test("an unexpected failure is a plain 500, still marked in preview", async () => {
  const env = { PREVIEW: "1", ASSETS: { fetch() { throw new Error("boom"); } } };
  const response = await send(env, "/anything");
  assert.equal(response.status, 500);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});
