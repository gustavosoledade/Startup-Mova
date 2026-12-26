import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2.121.0/cors";

const origins = new Set(
  (Deno.env.get("MOVA_ALLOWED_ORIGINS") || "https://partymova.app,https://www.partymova.app")
    .split(",").map((value) => value.trim()).filter(Boolean),
);

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  if (origin && !origins.has(origin)) return new Response(null, { status: 403 });
  const headers = new Headers(corsHeaders);
  headers.delete("Access-Control-Allow-Origin");
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Vary", "Origin");
  headers.set("Cache-Control", "no-store");

  const reply = (status: number, body: object) => Response.json(body, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, { error: "not_authenticated" });

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply(503, { error: "service_unavailable" });
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return reply(401, { error: "not_authenticated" });
  const args = { account_id: data.user.id };

  const pending = (step: string, code?: string) => {
    console.error("delete-account", step, code || "");
    return reply(503, { error: "deletion_incomplete" });
  };

  try {
    for (let round = 0; round < 10; round++) {
      const { data: files, error: listError } = await admin.rpc("mova_account_files", args);
      if (listError) return pending("list_storage", listError.code);
      if (!files.length) {
        const { error: finalizeError } = await admin.rpc("mova_finalize_account_deletion", args);
        if (finalizeError) return pending("finalize", finalizeError.code);
        return reply(200, { ok: true });
      }
      const buckets = new Map<string, string[]>();
      for (const { bucket_id, name } of files) {
        const paths = buckets.get(bucket_id) || [];
        paths.push(name);
        buckets.set(bucket_id, paths);
      }
      for (const [bucket, paths] of buckets) {
        const { error: removeError } = await admin.storage.from(bucket).remove(paths);
        if (removeError) return pending("remove_storage");
      }
    }
    return pending("more_files");
  } catch {
    return pending("unexpected_failure");
  }
});
