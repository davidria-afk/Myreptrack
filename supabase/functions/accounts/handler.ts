import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const redirectTo = Deno.env.get("APP_URL") ?? "https://davidria-afk.github.io/Myreptrack/";
const headers = {
  "Access-Control-Allow-Origin": new URL(redirectTo).origin,
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
function respond(status: number) {
  return Response.json({ ok: status === 200 }, { headers, status });
}
export async function accounts(req: Request) {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return respond(405);
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return respond(401);
  try {
    const server = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
    } = await server.auth.getUser(token);
    if (!user) return respond(401);
    const members = server.from("members");
    const { data: actor } = await members
      .select("role,blocked")
      .eq("id", user.id)
      .single();
    if (!actor || actor.blocked) return respond(403);
    const { action, id, email } = await req.json();
    const self = action === "delete" && id === user.id;
    if (!self && actor.role !== "admin") return respond(403);
    if (action === "invite") {
      if (
        typeof email !== "string" ||
        email.length > 254 ||
        !/^\S+@\S+\.\S+$/.test(email)
      )
        return respond(400);
      const { data, error } = await server.auth.admin.inviteUserByEmail(email, {
        redirectTo,
      });
      if (error || !data.user) return respond(409);
      // Resending must never reset a role or clear a block.
      const saved = await members.upsert(
        { id: data.user.id },
        { ignoreDuplicates: true },
      );
      return respond(saved.error ? 500 : 200);
    }
    if (typeof id !== "string" || (id === user.id && !self))
      return respond(400);
    const { data: target } = await members.select("role").eq("id", id).single();
    if (!target || (target.role === "admin" && !self)) return respond(403);
    if (action === "delete") {
      const { error } = await server.auth.admin.deleteUser(id);
      return respond(error ? 409 : 200);
    }
    if (!["block", "unblock", "promote"].includes(action)) return respond(400);
    const { error } = await members
      .update(
        action === "promote"
          ? { role: "admin" }
          : { blocked: action === "block" },
      )
      .eq("id", id)
      .eq("role", "member")
      .select("id")
      .single();
    return respond(error ? 409 : 200);
  } catch {
    return respond(400);
  }
}
