const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
  });
}
function isPublicHostname(host) {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const p = h.split(".").map(Number);
    if (p[0] === 10 || p[0] === 127 || p[0] === 0 || p[0] >= 224) return false;
    if (p[0] === 169 && p[1] === 254) return false;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return false;
    if (p[0] === 192 && p[1] === 168) return false;
  }
  return true;
}
function validateUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Uno dei link non è valido."); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Sono ammessi solo link HTTP o HTTPS.");
  if (!isPublicHostname(url.hostname)) throw new Error("Indirizzo non consentito.");
  return url;
}
function clean(s, max = 500) {
  return String(s || "").replace(/\s+/g, " ").trim().slice(0, max);
}
function decodeHtml(s) {
  return String(s || "").replace(/&amp;/g,"&").replace(/&quot;/g,'"')
    .replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">")
    .replace(/&#x([0-9a-f]+);/gi,(_,x)=>String.fromCodePoint(parseInt(x,16)))
    .replace(/&#(\d+);/g,(_,x)=>String.fromCodePoint(Number(x)));
}
function meta(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, "i")
  ];
  for (const re of patterns) { const m = html.match(re); if (m) return decodeHtml(m[1]); }
  return "";
}
function fromJsonLd(html) {
  const scripts = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const candidates = [];
  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const visit = x => {
        if (!x || typeof x !== "object") return;
        if (Array.isArray(x)) return x.forEach(visit);
        const types = [].concat(x["@type"] || []);
        if (types.some(t => /Product|ProductGroup/i.test(t))) candidates.push(x);
        if (x["@graph"]) visit(x["@graph"]);
        if (x.itemListElement) visit(x.itemListElement);
      };
      visit(parsed);
    } catch {}
  }
  return candidates[0] || null;
}
async function inspect(rawUrl) {
  let url = validateUrl(rawUrl);
  let response;
  for (let hop = 0; hop < 4; hop++) {
    response = await fetch(url.href, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ScegliBene/1.0; +https://example.com)", "Accept": "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(10000)
    });
    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.get("Location");
      if (!location) break;
      url = validateUrl(new URL(location, url).href);
      continue;
    }
    break;
  }
  if (!response || !response.ok) throw new Error(`Il sito non ha consentito la lettura (HTTP ${response?.status || "?"}).`);
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html")) throw new Error("Il link non punta a una pagina HTML leggibile.");
  const html = (await response.text()).slice(0, 1_500_000);
  const product = fromJsonLd(html);
  let title = clean(product?.name || meta(html,"og:title") || meta(html,"twitter:title") || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1] || url.hostname, 180);
  let description = clean(product?.description || meta(html,"og:description") || meta(html,"description"), 240);
  let rawPrice = product?.offers?.price ?? product?.offers?.lowPrice ?? product?.offers?.[0]?.price ?? null;
  let currency = product?.offers?.priceCurrency ?? product?.offers?.[0]?.priceCurrency ?? "EUR";
  if (rawPrice == null) rawPrice = meta(html,"product:price:amount") || meta(html,"og:price:amount") || null;
  currency = meta(html,"product:price:currency") || meta(html,"og:price:currency") || currency;
  const price = rawPrice !== null && rawPrice !== "" && Number.isFinite(Number(rawPrice)) ? Number(rawPrice) : null;
  return { url: url.href, host: url.hostname, title, description, price, currency: clean(currency,8).toUpperCase() || "EUR" };
}
export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    const path = new URL(request.url).pathname;
    if (request.method !== "POST" || path !== "/compare") return json({error:"Endpoint non trovato."},404);
    try {
      const body = await request.json();
      if (!Array.isArray(body.urls) || body.urls.length !== 2) return json({error:"Invia esattamente due link."},400);
      const items = await Promise.all(body.urls.map(async url => {
        try { return await inspect(url); }
        catch (e) { return {url:String(url),host:(()=>{try{return new URL(url).hostname}catch{return ""}})(),title:"Dati non disponibili",description:clean(e.message,180),price:null,currency:"EUR",error:true}; }
      }));
      return json({items});
    } catch (e) {
      return json({error:"Richiesta non valida."},400);
    }
  }
};
