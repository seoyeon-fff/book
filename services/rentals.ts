import { createClient } from "@/lib/supabase/client";

export type DeliveryStatus =
  | "delivering"
  | "renting"
  | "return_requested"
  | "returned";

export interface DeliveryHistoryItem {
  id: string;
  orderId: string | null;
  bookKey: number;
  title: string;
  author: string;
  status: DeliveryStatus;
  paymentStatus: string;
  amount: number | null;
  address: string;
  plan: "single" | "monthly_pass";
  rentedAt: string;
  dueAt: string;
  returnedAt: string | null;
}

export async function fetchDeliveryHistory(
  userId: string
): Promise<DeliveryHistoryItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("rentals")
    .select(
      "id, order_id, book_번호, book_서명, author, status, payment_status, amount, address, plan, rented_at, due_at, returned_at"
    )
    .eq("user_id", userId)
    .order("rented_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: String(row.id),
    orderId: row.order_id ? String(row.order_id) : null,
    bookKey: Number(row.book_번호),
    title: String(row.book_서명 ?? ""),
    author: String(row.author ?? "저자 미상"),
    status: (row.status as DeliveryStatus) ?? "delivering",
    paymentStatus: String(row.payment_status ?? "paid"),
    amount: typeof row.amount === "number" ? row.amount : null,
    address: String(row.address ?? ""),
    plan: row.plan === "monthly_pass" ? "monthly_pass" : "single",
    rentedAt: String(row.rented_at).slice(0, 10),
    dueAt: String(row.due_at).slice(0, 10),
    returnedAt: row.returned_at ? String(row.returned_at).slice(0, 10) : null,
  }));
}
