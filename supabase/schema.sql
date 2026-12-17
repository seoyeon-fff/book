-- 인천광역시 책숲: 사용자(users) 및 대여·예약·찜·서재·피드 테이블 생성 및 RLS 정책
-- 원본 도서 테이블(book1)은 읽기 전용으로 유지합니다.

-- 0. 사용자 (users) - Supabase Auth(auth.users)와 자동 연동
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON TABLE public.users TO anon, authenticated;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view and update own profile" ON public.users;
CREATE POLICY "Users can view and update own profile"
  ON public.users FOR ALL TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    avatar_url = EXCLUDED.avatar_url;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 1. 대여 (rentals)
CREATE TABLE IF NOT EXISTS public.rentals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  book_번호 bigint NOT NULL,
  book_서명 text NOT NULL,
  status text NOT NULL DEFAULT 'delivering', -- delivering | renting | return_requested | returned
  address text,
  plan text DEFAULT 'single',
  rented_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  returned_at timestamptz
);

ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'delivering';
ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS plan text DEFAULT 'single';

-- 2. 예약 (reservations)
CREATE TABLE IF NOT EXISTS public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  book_번호 bigint NOT NULL,
  book_서명 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'waiting' -- waiting | ready | cancelled
);

-- 3. 찜 (wishlists)
CREATE TABLE IF NOT EXISTS public.wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  book_번호 bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book_번호)
);

-- 4. 내 서재 (shelves)
CREATE TABLE IF NOT EXISTS public.shelves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. 서재 도서 (shelf_books)
CREATE TABLE IF NOT EXISTS public.shelf_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shelf_id uuid NOT NULL REFERENCES public.shelves(id) ON DELETE CASCADE,
  book_번호 bigint NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shelf_id, book_번호)
);

-- 6. 독서 피드 (feed_posts)
CREATE TABLE IF NOT EXISTS public.feed_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  book_번호 bigint,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- PostgREST API 접근 권한 부여 (anon, authenticated)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.rentals,
  public.reservations,
  public.wishlists,
  public.shelves,
  public.shelf_books,
  public.feed_posts
TO anon, authenticated;

-- RLS 활성화
ALTER TABLE public.rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shelves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shelf_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_posts ENABLE ROW LEVEL SECURITY;

-- 인증된 사용자(authenticated) 및 임시 사용자 데모(anon)용 정책
-- 추후 Supabase Auth 연동 시 auth.uid()::text = user_id 조건으로 제한 가능
DROP POLICY IF EXISTS "Authenticated and anon read/write rentals" ON public.rentals;
CREATE POLICY "Authenticated and anon read/write rentals"
  ON public.rentals FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated and anon read/write reservations" ON public.reservations;
CREATE POLICY "Authenticated and anon read/write reservations"
  ON public.reservations FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated and anon read/write wishlists" ON public.wishlists;
CREATE POLICY "Authenticated and anon read/write wishlists"
  ON public.wishlists FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated and anon read/write shelves" ON public.shelves;
CREATE POLICY "Authenticated and anon read/write shelves"
  ON public.shelves FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated and anon read/write shelf_books" ON public.shelf_books;
CREATE POLICY "Authenticated and anon read/write shelf_books"
  ON public.shelf_books FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated and anon read/write feed_posts" ON public.feed_posts;
DROP POLICY IF EXISTS "Public can read all feed_posts" ON public.feed_posts;
DROP POLICY IF EXISTS "Authenticated users can insert own feed_posts" ON public.feed_posts;
DROP POLICY IF EXISTS "Users can update own feed_posts" ON public.feed_posts;
DROP POLICY IF EXISTS "Users can delete own feed_posts" ON public.feed_posts;

REVOKE ALL ON TABLE public.feed_posts FROM anon;
GRANT SELECT ON TABLE public.feed_posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.feed_posts TO authenticated;

CREATE POLICY "Public can read all feed_posts"
  ON public.feed_posts FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert own feed_posts"
  ON public.feed_posts FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update own feed_posts"
  ON public.feed_posts FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can delete own feed_posts"
  ON public.feed_posts FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id);

-- 7. 장바구니 (cart_items)
CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_key text NOT NULL,
  title text NOT NULL,
  author text,
  publisher text,
  cover_url text,
  isbn text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book_key)
);

GRANT SELECT, INSERT, DELETE ON TABLE public.cart_items TO authenticated;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage own cart_items" ON public.cart_items;
CREATE POLICY "Authenticated users can manage own cart_items"
  ON public.cart_items FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8. 장바구니 결제(대여 확정) 트랜잭션 RPC
CREATE OR REPLACE FUNCTION public.checkout_cart(plan text, address text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_active_count int;
  v_cart_count int;
  v_max_rentals int := 3;
  v_item record;
  v_stock int;
  v_rented int;
  v_failed_books text[] := '{}';
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', '로그인이 필요합니다.', 'failed_books', v_failed_books);
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.rentals
  WHERE user_id = v_uid::text AND returned_at IS NULL;

  SELECT count(*) INTO v_cart_count
  FROM public.cart_items
  WHERE user_id = v_uid;

  IF v_cart_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', '장바구니가 비어 있습니다.', 'failed_books', v_failed_books);
  END IF;

  IF v_active_count + v_cart_count > v_max_rentals THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('1인 최대 대여 권수(%s권)를 초과했습니다.', v_max_rentals),
      'failed_books', v_failed_books
    );
  END IF;

  -- 재고 검증
  FOR v_item IN
    SELECT * FROM public.cart_items WHERE user_id = v_uid
  LOOP
    SELECT COALESCE(수량, 0) INTO v_stock
    FROM public.book1
    WHERE 번호 = v_item.book_key::bigint;

    SELECT count(*) INTO v_rented
    FROM public.rentals
    WHERE book_번호 = v_item.book_key::bigint AND returned_at IS NULL;

    IF COALESCE(v_stock, 0) - v_rented <= 0 THEN
      v_failed_books := array_append(v_failed_books, v_item.title);
    END IF;
  END LOOP;

  IF array_length(v_failed_books, 1) > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', '재고가 부족한 도서가 있어 대여를 확정할 수 없습니다.',
      'failed_books', to_jsonb(v_failed_books)
    );
  END IF;

  -- rentals로 이동 후 장바구니 비우기
  INSERT INTO public.rentals (user_id, book_번호, book_서명, status, address, plan)
  SELECT v_uid::text, book_key::bigint, title, 'delivering', address, plan
  FROM public.cart_items
  WHERE user_id = v_uid;

  DELETE FROM public.cart_items WHERE user_id = v_uid;

  RETURN jsonb_build_object('ok', true, 'count', v_cart_count, 'failed_books', '[]'::jsonb);
END;
$$;

-- 9. 도서별 미반납 대여 수량 집계 RPC (개인정보 제외, 비로그인/타계정 공용)
CREATE OR REPLACE FUNCTION public.get_active_rental_counts()
RETURNS TABLE (book_번호 bigint, active_count int)
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  SELECT book_번호, count(*)::int AS active_count
  FROM public.rentals
  WHERE returned_at IS NULL
    AND COALESCE(status, 'renting') <> 'returned'
  GROUP BY book_번호;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_rental_counts() TO anon, authenticated;

-- 10. 피드 북마크 (feed_bookmarks)
CREATE TABLE IF NOT EXISTS public.feed_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, post_id)
);

GRANT SELECT, INSERT, DELETE ON TABLE public.feed_bookmarks TO authenticated;
ALTER TABLE public.feed_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own feed_bookmarks" ON public.feed_bookmarks;
CREATE POLICY "Users can manage own feed_bookmarks"
  ON public.feed_bookmarks FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 11. 배송 기록(rentals) 보완 컬럼 및 인덱스
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS author text;
CREATE INDEX IF NOT EXISTS idx_rentals_user_rented_at
  ON public.rentals (user_id, rented_at DESC);

-- 12. 피드 기능 구체화: feed_posts 보완 및 feed_likes 테이블 생성
ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS author_name text;
ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS updated_at timestamptz;

CREATE TABLE IF NOT EXISTS public.feed_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, post_id)
);

GRANT SELECT ON TABLE public.feed_likes TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.feed_likes TO authenticated;
ALTER TABLE public.feed_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read all feed_likes" ON public.feed_likes;
CREATE POLICY "Public can read all feed_likes"
  ON public.feed_likes FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Users can insert own feed_likes" ON public.feed_likes;
CREATE POLICY "Users can insert own feed_likes"
  ON public.feed_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own feed_likes" ON public.feed_likes;
CREATE POLICY "Users can delete own feed_likes"
  ON public.feed_likes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 13. 토스페이먼츠 주문(orders) 및 재고 홀드·확정 RPC
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL,
  amount integer NOT NULL,
  address text NOT NULL,
  items jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | paid | verifying | cancelled | failed
  payment_key text UNIQUE,
  hold_expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS order_id text;
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS amount integer;
ALTER TABLE public.rentals ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'paid';

GRANT SELECT ON TABLE public.orders TO authenticated;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
CREATE POLICY "Users can view own orders"
  ON public.orders FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 결제 준비 RPC: 재고(만료되지 않은 홀드 포함) 및 1인 최대 권수 검증 후 스냅샷 저장
CREATE OR REPLACE FUNCTION public.prepare_order(
  p_order_id text,
  p_plan text,
  p_address text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_active_count int;
  v_cart_count int;
  v_max_rentals int := 3;
  v_item record;
  v_stock int;
  v_rented int;
  v_held int;
  v_items jsonb := '[]'::jsonb;
  v_amount int;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', '로그인이 필요합니다.');
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.rentals
  WHERE user_id = v_uid::text AND returned_at IS NULL AND COALESCE(status, 'renting') <> 'returned';

  SELECT count(*) INTO v_cart_count
  FROM public.cart_items
  WHERE user_id = v_uid;

  IF v_cart_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', '장바구니가 비어 있습니다.');
  END IF;

  IF v_active_count + v_cart_count > v_max_rentals THEN
    RETURN jsonb_build_object('ok', false, 'error', format('1인 최대 대여 권수(%s권)를 초과했습니다.', v_max_rentals));
  END IF;

  FOR v_item IN SELECT * FROM public.cart_items WHERE user_id = v_uid LOOP
    SELECT COALESCE(수량, 0) INTO v_stock FROM public.book1 WHERE 번호 = v_item.book_key::bigint;
    SELECT count(*) INTO v_rented FROM public.rentals WHERE book_번호 = v_item.book_key::bigint AND returned_at IS NULL AND COALESCE(status, 'renting') <> 'returned';
    SELECT count(*) INTO v_held FROM public.orders o, jsonb_array_elements(o.items) elem
      WHERE o.status = 'pending' AND o.hold_expires_at > now() AND (elem->>'book_key') = v_item.book_key;

    IF COALESCE(v_stock, 0) - v_rented - v_held <= 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', format('"%s" 도서의 재고가 부족합니다.', v_item.title));
    END IF;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'book_key', v_item.book_key,
      'title', v_item.title,
      'author', COALESCE(v_item.author, '저자 미상'),
      'publisher', COALESCE(v_item.publisher, ''),
      'cover_url', COALESCE(v_item.cover_url, '')
    ));
  END LOOP;

  IF p_plan = 'monthly_pass' THEN
    v_amount := 9900;
  ELSE
    v_amount := v_cart_count * 2000 + 1500;
  END IF;

  INSERT INTO public.orders (order_id, user_id, plan, amount, address, items, status)
  VALUES (p_order_id, v_uid, p_plan, v_amount, p_address, v_items, 'pending');

  RETURN jsonb_build_object('ok', true, 'orderId', p_order_id, 'amount', v_amount, 'count', v_cart_count);
END;
$$;

-- 결제 승인 후 대여 확정 RPC (멱등성 보장)
CREATE OR REPLACE FUNCTION public.confirm_order_payment(
  p_order_id text,
  p_payment_key text,
  p_amount integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order record;
  v_elem jsonb;
  v_count int;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', '로그인이 필요합니다.');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE order_id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.user_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'error', '주문을 찾을 수 없습니다.');
  END IF;

  IF v_order.status = 'paid' THEN
    RETURN jsonb_build_object('ok', true, 'count', jsonb_array_length(v_order.items), 'already_paid', true);
  END IF;

  IF v_order.amount <> p_amount THEN
    RETURN jsonb_build_object('ok', false, 'error', '결제 금액이 주문 정보와 일치하지 않습니다.');
  END IF;

  UPDATE public.orders
  SET status = 'paid', payment_key = p_payment_key, paid_at = now()
  WHERE order_id = p_order_id;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(v_order.items) LOOP
    INSERT INTO public.rentals (user_id, book_번호, book_서명, author, status, address, plan, order_id, amount, payment_status)
    VALUES (
      v_uid::text,
      (v_elem->>'book_key')::bigint,
      v_elem->>'title',
      v_elem->>'author',
      'delivering',
      v_order.address,
      v_order.plan,
      p_order_id,
      v_order.amount,
      'paid'
    );

    DELETE FROM public.cart_items
    WHERE user_id = v_uid AND book_key = (v_elem->>'book_key');
  END LOOP;

  v_count := jsonb_array_length(v_order.items);
  RETURN jsonb_build_object('ok', true, 'count', v_count);
END;
$$;

GRANT EXECUTE ON FUNCTION public.prepare_order(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(text, text, integer) TO authenticated;

-- 14. 운영자 전용 관리자 권한(role, is_admin) 및 관리자 RPC
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'admin'));

-- 일반 사용자가 자기 role을 직접 수정하지 못하도록 컬럼 단위 UPDATE 제한
REVOKE UPDATE ON TABLE public.users FROM authenticated;
GRANT UPDATE (email, full_name, avatar_url) ON TABLE public.users TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 관리자 전용 조회 RLS 정책
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
CREATE POLICY "Admins can view all users"
  ON public.users FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can view all orders" ON public.orders;
CREATE POLICY "Admins can view all orders"
  ON public.orders FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can view all rentals" ON public.rentals;
CREATE POLICY "Admins can view all rentals"
  ON public.rentals FOR SELECT TO authenticated
  USING (public.is_admin());

-- 관리자 전용 배송·수거 상태 변경 RPC
CREATE OR REPLACE FUNCTION public.admin_update_rental_status(
  p_rental_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;

  IF p_status NOT IN ('delivering', 'renting', 'return_requested', 'returned') THEN
    RETURN jsonb_build_object('ok', false, 'error', '유효하지 않은 상태값입니다.');
  END IF;

  UPDATE public.rentals
  SET
    status = p_status,
    returned_at = CASE WHEN p_status = 'returned' THEN COALESCE(returned_at, now()) ELSE NULL END
  WHERE id = p_rental_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 관리자 전용 피드 삭제 RPC
CREATE OR REPLACE FUNCTION public.admin_delete_feed_post(p_post_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;

  DELETE FROM public.feed_posts WHERE id = p_post_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_rental_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_feed_post(uuid) TO authenticated;

-- 15. 관리자 고도화: 피드 숨김, 대시보드 집계, 상태 전이 검증, 회원 역할 변경 RPC
ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS "Public can read all feed_posts" ON public.feed_posts;
CREATE POLICY "Public can read visible feed_posts"
  ON public.feed_posts FOR SELECT TO anon, authenticated
  USING (is_hidden = false OR auth.uid()::text = user_id OR public.is_admin());

-- 정방향 상태 전이만 허용하는 배송·수거 상태 변경 RPC
CREATE OR REPLACE FUNCTION public.admin_update_rental_status(
  p_rental_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_curr text;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;

  SELECT status INTO v_curr FROM public.rentals WHERE id = p_rental_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', '대여 건을 찾을 수 없습니다.');
  END IF;

  IF NOT (
    (v_curr = 'delivering' AND p_status = 'renting') OR
    (v_curr = 'renting' AND p_status = 'return_requested') OR
    (v_curr = 'return_requested' AND p_status = 'returned')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', format('허용되지 않는 상태 전이입니다 (%s -> %s).', v_curr, p_status));
  END IF;

  UPDATE public.rentals
  SET
    status = p_status,
    returned_at = CASE WHEN p_status = 'returned' THEN COALESCE(returned_at, now()) ELSE returned_at END
  WHERE id = p_rental_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 피드 숨김/해제 RPC
CREATE OR REPLACE FUNCTION public.admin_toggle_feed_hidden(
  p_post_id uuid,
  p_hidden boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;
  UPDATE public.feed_posts SET is_hidden = p_hidden WHERE id = p_post_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 회원 역할 변경 RPC (본인 해제 및 마지막 관리자 해제 방지)
CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_target_user_id uuid,
  p_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_admin_count int;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;

  IF p_role NOT IN ('user', 'admin') THEN
    RETURN jsonb_build_object('ok', false, 'error', '유효하지 않은 역할입니다.');
  END IF;

  IF p_target_user_id = auth.uid() AND p_role = 'user' THEN
    RETURN jsonb_build_object('ok', false, 'error', '본인의 관리자 권한은 스스로 해제할 수 없습니다.');
  END IF;

  IF p_role = 'user' THEN
    SELECT count(*) INTO v_admin_count FROM public.users WHERE role = 'admin';
    IF v_admin_count <= 1 THEN
      RETURN jsonb_build_object('ok', false, 'error', '마지막 관리자는 해제할 수 없습니다.');
    END IF;
  END IF;

  UPDATE public.users SET role = p_role WHERE id = p_target_user_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 관리자 대시보드 통계 집계 RPC
CREATE OR REPLACE FUNCTION public.admin_get_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today_orders int;
  v_month_orders int;
  v_paid_sum bigint;
  v_verifying_orders int;
  v_delivering int;
  v_renting int;
  v_return_req int;
  v_overdue int;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;

  SELECT count(*) INTO v_today_orders FROM public.orders WHERE created_at::date = current_date;
  SELECT count(*) INTO v_month_orders FROM public.orders WHERE date_trunc('month', created_at) = date_trunc('month', now());
  SELECT COALESCE(sum(amount), 0) INTO v_paid_sum FROM public.orders WHERE status = 'paid';
  SELECT count(*) INTO v_verifying_orders FROM public.orders WHERE status = 'verifying';

  SELECT count(*) INTO v_delivering FROM public.rentals WHERE status = 'delivering';
  SELECT count(*) INTO v_renting FROM public.rentals WHERE status = 'renting';
  SELECT count(*) INTO v_return_req FROM public.rentals WHERE status = 'return_requested';
  SELECT count(*) INTO v_overdue FROM public.rentals WHERE returned_at IS NULL AND status <> 'returned' AND due_at < now();

  RETURN jsonb_build_object(
    'ok', true,
    'todayOrders', v_today_orders,
    'monthOrders', v_month_orders,
    'paidSum', v_paid_sum,
    'verifyingOrders', v_verifying_orders,
    'delivering', v_delivering,
    'renting', v_renting,
    'returnRequested', v_return_req,
    'overdue', v_overdue
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_toggle_feed_hidden(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_stats() TO authenticated;

-- 16. 관리자 감사 로그 (admin_audit_logs)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  before jsonb,
  after jsonb,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON TABLE public.admin_audit_logs TO authenticated;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can view audit logs"
  ON public.admin_audit_logs FOR SELECT TO authenticated
  USING (public.is_admin());

-- 감사 로그 기록이 포함된 관리자 RPC 갱신
CREATE OR REPLACE FUNCTION public.admin_update_rental_status(
  p_rental_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_curr text;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;

  SELECT status INTO v_curr FROM public.rentals WHERE id = p_rental_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', '대여 건을 찾을 수 없습니다.');
  END IF;

  IF NOT (
    (v_curr = 'delivering' AND p_status = 'renting') OR
    (v_curr = 'renting' AND p_status = 'return_requested') OR
    (v_curr = 'return_requested' AND p_status = 'returned')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', format('허용되지 않는 상태 전이입니다 (%s -> %s).', v_curr, p_status));
  END IF;

  UPDATE public.rentals
  SET
    status = p_status,
    returned_at = CASE WHEN p_status = 'returned' THEN COALESCE(returned_at, now()) ELSE returned_at END
  WHERE id = p_rental_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, before, after)
  VALUES (auth.uid(), 'update_rental_status', 'rental', p_rental_id::text, jsonb_build_object('status', v_curr), jsonb_build_object('status', p_status));

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_feed_hidden(
  p_post_id uuid,
  p_hidden boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;
  UPDATE public.feed_posts SET is_hidden = p_hidden WHERE id = p_post_id;
  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, after)
  VALUES (auth.uid(), CASE WHEN p_hidden THEN 'hide_feed' ELSE 'unhide_feed' END, 'feed_post', p_post_id::text, jsonb_build_object('is_hidden', p_hidden));
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_feed_post(p_post_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;
  DELETE FROM public.feed_posts WHERE id = p_post_id;
  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id)
  VALUES (auth.uid(), 'delete_feed', 'feed_post', p_post_id::text);
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_target_user_id uuid,
  p_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_admin_count int;
  v_prev_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', '관리자 권한이 필요합니다.');
  END IF;
  IF p_role NOT IN ('user', 'admin') THEN
    RETURN jsonb_build_object('ok', false, 'error', '유효하지 않은 역할입니다.');
  END IF;
  IF p_target_user_id = auth.uid() AND p_role = 'user' THEN
    RETURN jsonb_build_object('ok', false, 'error', '본인의 관리자 권한은 스스로 해제할 수 없습니다.');
  END IF;
  IF p_role = 'user' THEN
    SELECT count(*) INTO v_admin_count FROM public.users WHERE role = 'admin';
    IF v_admin_count <= 1 THEN
      RETURN jsonb_build_object('ok', false, 'error', '마지막 관리자는 해제할 수 없습니다.');
    END IF;
  END IF;

  SELECT role INTO v_prev_role FROM public.users WHERE id = p_target_user_id;
  UPDATE public.users SET role = p_role WHERE id = p_target_user_id;
  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, before, after)
  VALUES (auth.uid(), 'set_user_role', 'user', p_target_user_id::text, jsonb_build_object('role', v_prev_role), jsonb_build_object('role', p_role));
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 17. 이용자 수거 요청 -> 관리자 반납 완료 흐름
ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS return_requested_at timestamptz;

CREATE OR REPLACE FUNCTION public.request_rental_return(p_rental_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', '로그인이 필요합니다.');
  END IF;

  SELECT id, user_id, status INTO v_row
  FROM public.rentals
  WHERE id = p_rental_id;

  IF NOT FOUND OR v_row.user_id <> v_uid::text THEN
    RETURN jsonb_build_object('ok', false, 'error', '본인의 대여 건만 수거 요청할 수 있습니다.');
  END IF;

  IF v_row.status = 'return_requested' THEN
    RETURN jsonb_build_object('ok', false, 'error', '이미 수거 요청이 완료된 도서입니다.');
  END IF;

  IF v_row.status <> 'renting' THEN
    RETURN jsonb_build_object('ok', false, 'error', '배송 완료(대여 중) 상태에서만 수거 요청이 가능합니다.');
  END IF;

  UPDATE public.rentals
  SET status = 'return_requested', return_requested_at = now()
  WHERE id = p_rental_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.request_rental_return(uuid) TO authenticated;

-- 18. 반납 예정일 7일 연장 기능 (extension_count, extended_at, extend_rental RPC)
ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS extension_count int NOT NULL DEFAULT 0;
ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS extended_at timestamptz;

CREATE OR REPLACE FUNCTION public.extend_rental(p_rental_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row record;
  v_new_due timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', '로그인이 필요합니다.');
  END IF;

  SELECT id, user_id, status, due_at, extension_count
  INTO v_row
  FROM public.rentals
  WHERE id = p_rental_id
  FOR UPDATE;

  IF NOT FOUND OR v_row.user_id <> v_uid::text THEN
    RETURN jsonb_build_object('ok', false, 'error', '본인의 대여 건만 연장할 수 있습니다.');
  END IF;

  IF v_row.status <> 'renting' THEN
    RETURN jsonb_build_object('ok', false, 'error', '대여 중 상태에서만 반납 예정일을 연장할 수 있습니다.');
  END IF;

  IF v_row.extension_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', '이미 한 번 연장한 도서입니다');
  END IF;

  IF v_row.due_at < now() THEN
    RETURN jsonb_build_object('ok', false, 'error', '반납 예정일이 지나 연장할 수 없습니다');
  END IF;

  v_new_due := v_row.due_at + interval '7 days';

  UPDATE public.rentals
  SET
    due_at = v_new_due,
    extension_count = extension_count + 1,
    extended_at = now()
  WHERE id = p_rental_id AND extension_count = 0;

  RETURN jsonb_build_object('ok', true, 'due_at', to_char(v_new_due, 'YYYY-MM-DD'));
END;
$$;

GRANT EXECUTE ON FUNCTION public.extend_rental(uuid) TO authenticated;
