import { createClient } from "@/lib/supabase/client";

export interface CartItem {
  id: string;
  user_id: string;
  book_key: string;
  title: string;
  author: string | null;
  publisher: string | null;
  cover_url: string | null;
  isbn: string | null;
  created_at: string;
}

export interface AddCartItemInput {
  book_key: string;
  title: string;
  author: string | null;
  publisher: string | null;
  cover_url: string | null;
  isbn?: string | null;
}

export interface CheckoutResult {
  ok: boolean;
  count?: number;
  error?: string;
  failed_books: string[];
}

export async function fetchCartItems(userId: string): Promise<CartItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("cart_items")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as CartItem[];
}

export async function addToCart(
  userId: string,
  item: AddCartItemInput
): Promise<CartItem> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("cart_items")
    .insert({
      user_id: userId,
      book_key: item.book_key,
      title: item.title,
      author: item.author,
      publisher: item.publisher,
      cover_url: item.cover_url,
      isbn: item.isbn ?? null,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("이미 장바구니에 담긴 도서입니다.");
    }
    throw new Error(error.message);
  }
  return data as CartItem;
}

export async function removeFromCart(
  userId: string,
  bookKey: string
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("user_id", userId)
    .eq("book_key", bookKey);

  if (error) throw new Error(error.message);
}

export async function checkoutCart(
  plan: "single" | "monthly_pass",
  address: string
): Promise<CheckoutResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("checkout_cart", {
    plan,
    address,
  });

  if (error) throw new Error(error.message);
  return (data ?? {
    ok: false,
    error: "결제 처리에 실패했습니다.",
    failed_books: [],
  }) as CheckoutResult;
}
