// Share page for the promo pictures (Cloudflare Pages project foodtruckapollo-promo).
// The picture is one big link to the app. Pictures are read from this public repository at REF.
const REF = "1f0bd61f4ecdbbc4ff48f6e4859074ae2b1dab00";
const APP = "https://foodtruckapollo.pages.dev/";
const FILES = new Set(["before-you-buy.jpg", "before-you-buy-card.jpg"]);

const page = (origin) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Before you buy the truck, run the numbers | Foodtruck Apollo</title>
<meta name="description" content="Plan your budget, menu and prices first, and see if the business can make money.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Foodtruck Apollo">
<meta property="og:title" content="Before you buy the truck, run the numbers">
<meta property="og:description" content="Plan your budget, menu and prices first, and see if the business can make money.">
<meta property="og:url" content="${origin}/">
<meta property="og:image" content="${origin}/before-you-buy-card.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Before you buy the truck, run the numbers first. A food truck open for business.">
<meta name="twitter:card" content="summary_large_image">
<style>body{margin:0;background:#0a1018;min-height:100vh;display:grid;place-items:center}a,img{display:block}img{width:auto;height:auto;max-width:100vw;max-height:100vh}</style>
</head><body><a href="${APP}"><img src="/before-you-buy.jpg" width="1122" height="1402" alt="Before you buy the truck, run the numbers first. Tap to open Foodtruck Apollo at foodtruckapollo.pages.dev."></a></body></html>`;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const file = url.pathname.slice(1);
    if (file === "") {
      return new Response(page(url.origin), {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
      });
    }
    if (!FILES.has(file)) return Response.redirect(`${url.origin}/`, 302);
    const image = await fetch(
      `https://raw.githubusercontent.com/Cmooreculinary/Footruck-Apollo/${REF}/promo/${file}`,
      { cf: { cacheEverything: true, cacheTtl: 31536000 } },
    );
    if (!image.ok) return new Response("Picture unavailable", { status: 502 });
    return new Response(image.body, {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
    });
  },
};
