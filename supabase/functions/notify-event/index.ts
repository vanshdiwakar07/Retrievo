import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function normalize(value: string) {
  return (value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function isPossibleMatch(a: any, b: any) {
  if (!a || !b || a.id === b.id || a.user_id === b.user_id) return false;
  if ((a.category || "").toLowerCase() !== (b.category || "").toLowerCase()) return false;
  if ((a.type || "").toLowerCase() === (b.type || "").toLowerCase()) return false;
  const left = normalize(a.name || "");
  const right = normalize(b.name || "");
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!apiKey || !from || !to) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!response.ok) {
    console.error("Resend error:", await response.text());
    return false;
  }
  return true;
}

async function addNotice(admin: any, userId: string, title: string, body: string, itemId?: string) {
  const { error } = await admin.from("notifications").insert({
    user_id: userId, title, body, item_id: itemId || null,
  });
  if (error) console.error("Notification insert error:", error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Missing user session" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const admin = createClient(supabaseUrl, serviceKey);
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

  const user = authData.user;
  const { event_type, item_id } = await req.json();
  const email = user.email || "";
  const name = user.user_metadata?.full_name || "Retrievo user";

  if (event_type === "login" || event_type === "signup") {
    const title = event_type === "login" ? "New sign-in to Retrievo" : "Welcome to Retrievo";
    const body = event_type === "login"
      ? "Your Retrievo account was just used to sign in."
      : "Your Retrievo account has been created successfully.";
    await addNotice(admin, user.id, title, body);
    await sendEmail(email, title, `<p>Hi ${name.replace(/[<>]/g, "")},</p><p>${body}</p><p>If this wasn't you, please reset your password.</p><p>— Retrievo</p>`);
    return json({ ok: true });
  }

  if (!item_id || !["report_created", "item_returned"].includes(event_type)) {
    return json({ error: "Unsupported event" }, 400);
  }

  const { data: item, error: itemError } = await admin.from("items")
    .select("id,user_id,name,category,type,description,location,status,reporter_name,contact_email")
    .eq("id", item_id).maybeSingle();
  if (itemError || !item) return json({ error: "Report not found" }, 404);
  if (item.user_id !== user.id) return json({ error: "You do not own this report" }, 403);

  const itemName = String(item.name || "your item");
  const isReturn = event_type === "item_returned";
  const ownTitle = isReturn ? "Item marked as returned" : "Your report was submitted";
  const ownBody = isReturn
    ? `${itemName} has been marked as returned in Retrievo.`
    : `Your ${item.type} report for ${itemName} is now available to signed-in campus users.`;
  await addNotice(admin, user.id, ownTitle, ownBody, String(item.id));
  await sendEmail(email, ownTitle, `<p>Hi ${name.replace(/[<>]/g, "")},</p><p>${ownBody}</p><p>— Retrievo</p>`);

  const { data: allItems, error: listError } = await admin.from("items")
    .select("id,user_id,name,category,type,status,reporter_name,contact_email")
    .eq("category", item.category)
    .eq("status", "active")
    .neq("user_id", user.id)
    .limit(200);
  if (!listError) {
    const matches = (allItems || []).filter((candidate: any) => isPossibleMatch(item, candidate));
    for (const match of matches) {
      const matchTitle = isReturn ? "A matching item was returned" : "Possible match for your report";
      const matchBody = isReturn
        ? `A related ${match.type} report for ${match.name} has been marked returned. Please check Retrievo for updates.`
        : `A possible ${item.type} match for your ${match.name} report has been posted. Check the item details on Retrievo and contact the other reporter to verify.`;
      await addNotice(admin, match.user_id, matchTitle, matchBody, String(item.id));
      const recipient = match.contact_email;
      if (recipient) {
        await sendEmail(recipient, matchTitle, `<p>Hi ${String(match.reporter_name || "there").replace(/[<>]/g, "")},</p><p>${matchBody}</p><p>Item: <b>${String(item.name).replace(/[<>]/g, "")}</b></p><p>Please verify the item before arranging a handover.</p><p>— Retrievo</p>`);
      }
    }
  } else {
    console.error("Match lookup failed:", listError.message);
  }

  return json({ ok: true });
});
