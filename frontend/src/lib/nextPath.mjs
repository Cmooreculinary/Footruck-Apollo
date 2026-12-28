// Where to go after signing in. Only addresses inside this site are followed.
export const HOME_AFTER_SIGN_IN = "/dashboard";

export const safeNext = (value, fallback = HOME_AFTER_SIGN_IN) => {
  // Browsers read "\" as "/" and drop tabs and newlines, so "/\evil.com" would leave the site.
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  const url = new URL(value, "http://this.site");
  if (url.origin !== "http://this.site" || url.pathname.startsWith("//") || url.pathname.replace(/\/+$/, "") === "/login") return fallback;
  return url.pathname + url.search + url.hash;
};

export const signInPath = (next, create = false) =>
  `/login?next=${encodeURIComponent(next)}${create ? "&new=1" : ""}`;
