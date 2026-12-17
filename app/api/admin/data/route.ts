import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { ADMIN_COOKIE_NAME } from "@/app/api/admin/verify-password/route";

function isVerifiedAdmin(request: Request): boolean {
  const cookieHeader = request.headers.get("cookie") ?? "";
  return cookieHeader.includes(`${ADMIN_COOKIE_NAME}=verified`);
}

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createSupabaseAdmin(url, serviceKey, {
    auth: { persistSession: false },
  });
}

export async function GET(request: Request) {
  if (!isVerifiedAdmin(request)) {
    return NextResponse.json({ error: "관리자 인증이 필요합니다." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const supabase = getAdminSupabase();

  if (type === "dashboard") {
    const [
      { data: orders },
      { data: rentals },
      { data: logs },
    ] = await Promise.all([
      supabase.from("orders").select("amount, status, created_at"),
      supabase.from("rentals").select("status, due_at, returned_at"),
      supabase
        .from("admin_audit_logs")
        .select("id, action, target_type, target_id, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);
    const nowIso = new Date().toISOString();

    const todayOrders = (orders ?? []).filter((o) =>
      String(o.created_at).startsWith(todayStr)
    ).length;
    const monthOrders = (orders ?? []).filter((o) =>
      String(o.created_at).startsWith(monthStr)
    ).length;
    const paidSum = (orders ?? [])
      .filter((o) => o.status === "paid")
      .reduce((acc, o) => acc + Number(o.amount ?? 0), 0);
    const verifyingOrders = (orders ?? []).filter(
      (o) => o.status === "verifying"
    ).length;

    const delivering = (rentals ?? []).filter((r) => r.status === "delivering").length;
    const renting = (rentals ?? []).filter((r) => r.status === "renting").length;
    const returnRequested = (rentals ?? []).filter(
      (r) => r.status === "return_requested"
    ).length;
    const overdue = (rentals ?? []).filter(
      (r) => !r.returned_at && r.status !== "returned" && String(r.due_at) < nowIso
    ).length;

    return NextResponse.json({
      stats: {
        todayOrders,
        monthOrders,
        paidSum,
        verifyingOrders,
        delivering,
        renting,
        returnRequested,
        overdue,
      },
      logs: logs ?? [],
    });
  }

  if (type === "orders") {
    const status = searchParams.get("status") ?? "all";
    const search = searchParams.get("search") ?? "";
    let query = supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .range(0, 99);
    if (status !== "all") query = query.eq("status", status);
    if (search.trim()) query = query.ilike("order_id", `%${search.trim()}%`);
    const { data } = await query;
    return NextResponse.json({ orders: data ?? [] });
  }

  if (type === "rentals") {
    const tab = searchParams.get("tab") ?? "delivering";
    let query = supabase
      .from("rentals")
      .select("id, order_id, user_id, book_번호, book_서명, status, rented_at, due_at, return_requested_at, extension_count")
      .order("rented_at", { ascending: false })
      .limit(100);
    if (tab === "overdue") {
      query = query
        .is("returned_at", null)
        .neq("status", "returned")
        .lt("due_at", new Date().toISOString());
    } else {
      query = query.eq("status", tab);
    }
    const { data: rows } = await query;
    const { data: userRows } = await supabase
      .from("users")
      .select("id, full_name, email");
    const userMap = new Map<string, { name: string; email: string }>();
    for (const u of userRows ?? []) {
      userMap.set(String(u.id), {
        name: String(u.full_name ?? "인천시민"),
        email: String(u.email ?? "-"),
      });
    }
    const enriched = (rows ?? []).map((r) => {
      const u = userMap.get(String(r.user_id));
      return {
        ...r,
        borrowerName: u?.name ?? "인천시민",
        borrowerEmail: u?.email ?? String(r.user_id).slice(0, 8),
      };
    });
    return NextResponse.json({ rentals: enriched });
  }

  if (type === "feeds") {
    const { data } = await supabase
      .from("feed_posts")
      .select("id, author_name, content, is_hidden, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    return NextResponse.json({ feeds: data ?? [] });
  }

  if (type === "users") {
    const { data } = await supabase
      .from("users")
      .select("id, email, full_name, role, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    return NextResponse.json({ users: data ?? [] });
  }

  return NextResponse.json({ error: "알 수 없는 요청 유형입니다." }, { status: 400 });
}

export async function POST(request: Request) {
  if (!isVerifiedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "관리자 인증이 필요합니다." }, { status: 401 });
  }

  const body = (await request.json()) as {
    action: string;
    id?: string;
    status?: string;
    hidden?: boolean;
    role?: "user" | "admin";
  };
  const supabase = getAdminSupabase();

  if (body.action === "update_rental_status" && body.id && body.status) {
    const { error } = await supabase
      .from("rentals")
      .update({
        status: body.status,
        returned_at: body.status === "returned" ? new Date().toISOString() : null,
      })
      .eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "toggle_feed_hidden" && body.id !== undefined) {
    const { error } = await supabase
      .from("feed_posts")
      .update({ is_hidden: Boolean(body.hidden) })
      .eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete_feed" && body.id) {
    const { error } = await supabase.from("feed_posts").delete().eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_user_role" && body.id && body.role) {
    const { error } = await supabase
      .from("users")
      .update({ role: body.role })
      .eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "지원하지 않는 작업입니다." }, { status: 400 });
}
