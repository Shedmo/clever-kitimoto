import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = request.headers.get("Authorization");
  if (!url || !serviceKey || !authHeader) return respond({ error: "Server auth is not configured." }, 503);

  const caller = createClient(url, serviceKey, { global: { headers: { Authorization: authHeader } } });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || callerData.user?.app_metadata?.role !== "admin") {
    return respond({ error: "Admin access required." }, 403);
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return respond({ error: "Invalid JSON." }, 400); }
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const role = String(body.role || "");
  const branchId = String(body.branchId || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: "A valid work email is required." }, 400);
  if (password.length < 8) return respond({ error: "Password must be at least 8 characters." }, 400);
  if (!(["seller", "manager"].includes(role))) return respond({ error: "Role must be seller or manager." }, 400);
  if (role === "seller" && !branchId) return respond({ error: "A branch is required for sellers." }, 400);

  const admin = createClient(url, serviceKey);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role, ...(role === "seller" ? { branch_id: branchId } : {}) },
  });
  if (error) return respond({ error: error.message }, 400);
  return respond({ id: data.user.id, email: data.user.email, role, branchId: role === "seller" ? branchId : null });
});
