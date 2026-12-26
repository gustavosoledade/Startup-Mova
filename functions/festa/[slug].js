// MOVA · Cloudflare Pages Function — /festa/<slug>
// -----------------------------------------------------------------------------
// Objetivo: sites de prévia (WhatsApp, Instagram, X etc.) não executam o
// JavaScript do app. Esta função responde a URL pública /festa/<slug> com as
// tags Open Graph da festa (nome, data/local e capa) e depois manda a pessoa
// para o app.
//
// Como entra na publicação (Cloudflare Pages):
//   1) O projeto precisa ser publicado como site estático (o Beta_Mova.html e
//      os arquivos da pasta na raiz do site).
//   2) A pasta "functions" fica na raiz do projeto; o Cloudflare Pages lê
//      functions/festa/[slug].js e publica a rota /festa/:slug sozinho.
//   3) Em Settings > Environment variables do Pages, configure:
//        SUPABASE_URL = https://SEU-PROJETO.supabase.co
//        SUPABASE_PUBLISHABLE_KEY = sb_publishable_... (a mesma chave pública)
//      Nenhuma chave secreta é usada aqui. Sem essas variáveis a função
//      devolve o card genérico da MOVA e não quebra.
//   4) Quando o domínio partymova.app estiver no ar, o link compartilhado pode
//      ser https://partymova.app/festa/<slug>; o app pode definir
//      window.MOVA_PUBLIC_BASE = "https://partymova.app" antes de carregar.
// -----------------------------------------------------------------------------

const APP_FALLBACK = "/";

function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDateBR(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "America/Bahia",
  });
}

function page({ title, description, image, url, slug }) {
  const appUrl = `${APP_FALLBACK}#/festa/${encodeURIComponent(slug || "")}`;
  const img = image || `${new URL("/mova-icon-512.png", url).href}`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(url)}">
<meta property="og:site_name" content="MOVA · move your night">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(appUrl)}">
<script>location.replace(${JSON.stringify(appUrl)});</script>
<style>body{background:#000;color:#fff;font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#4be38f}</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<p>${esc(description)}</p>
<p><a href="${esc(appUrl)}">Abrir a festa na MOVA</a></p>
</main>
</body>
</html>`;
}

export async function onRequestGet(context) {
  const { request, params, env } = context;
  const slug = String((params && params.slug) || "").trim();
  const url = new URL(request.url);
  const publicUrl = url.origin + url.pathname;
  const baseTitle = "MOVA · move your night";
  const baseDesc = "Todas as festas perto de você, num mapa só.";

  const supabaseUrl = String(env.SUPABASE_URL || "").replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
  const key = String(env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || "").trim();

  if (!slug || !supabaseUrl || !key) {
    return new Response(page({ title: baseTitle, description: baseDesc, url: publicUrl, slug }), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
    });
  }

  try {
    const q = new URLSearchParams();
    q.set("slug", `eq.${slug}`);
    q.set("status", "eq.publicado");
    q.set(
      "select",
      "nome,descricao,comeca_em,termina_em,local_nome,endereco,cidade,bairro,tipo,capa_url,slug,visibilidade",
    );
    q.set("limit", "1");
    const res = await fetch(`${supabaseUrl}/rest/v1/festas?${q.toString()}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" },
    });
    if (!res.ok) throw new Error("rest " + res.status);
    const rows = await res.json();
    const f = Array.isArray(rows) ? rows[0] : null;
    if (!f) {
      return new Response(page({ title: baseTitle, description: baseDesc, url: publicUrl, slug }), {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    const dateLabel = fmtDateBR(f.comeca_em);
    const place = [f.local_nome, f.cidade || f.bairro].filter(Boolean).join(", ");
    const description = [
      dateLabel,
      place,
      f.tipo === "gratuito" ? "Grátis" : "",
      String(f.descricao || "").slice(0, 120),
    ]
      .filter(Boolean)
      .join(" · ");
    let image = /^https?:\/\//i.test(f.capa_url || "") ? f.capa_url : "";
    if (image) {
      const cover = new URL(image);
      const object = cover.pathname.match(/^\/storage\/v1\/object\/public\/((?:capas|festas-media)\/.+)$/);
      if (cover.origin === new URL(supabaseUrl).origin && object) {
        image = "";
        const signed = await fetch(`${supabaseUrl}/storage/v1/object/sign/${object[1]}`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({ expiresIn: 120 }),
        });
        if (signed.ok) {
          const { signedURL } = await signed.json();
          if (signedURL?.startsWith("/object/sign/")) image = supabaseUrl + "/storage/v1" + signedURL;
        }
      }
    }
    const out = page({
      title: `${f.nome || "Festa"} · MOVA`,
      description: description || baseDesc,
      image,
      url: publicUrl,
      slug: f.slug || slug,
    });
    return new Response(out, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  } catch (e) {
    return new Response(page({ title: baseTitle, description: baseDesc, url: publicUrl, slug }), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
}
