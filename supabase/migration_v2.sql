-- ============================================================================
-- ClothPOS v2 Migration
-- ============================================================================
-- รันไฟล์นี้ 1 ครั้งใน Supabase SQL Editor เพื่ออัปเกรดฐานข้อมูลเดิมให้รองรับ:
-- 1) รูป QR ธนาคารร้าน (store_settings.bank_qr_url)
-- 2) ต้นทุนต่อตัว & กำไรขั้นต้น (products.cost_price, sale_items.unit_cost)
-- 3) การตั้งค่า LINE Messaging API (store_integrations — เฉพาะเจ้าของร้าน)
-- 4) สรุปปิดยอดเงินสดประจำวัน (daily_closings — เฉพาะเจ้าของร้าน)
-- ============================================================================

alter table public.store_settings
  add column if not exists bank_qr_url text;

alter table public.products
  add column if not exists cost_price numeric(12,2) not null default 0 check (cost_price >= 0);

alter table public.sale_items
  add column if not exists unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0);

create table if not exists public.store_integrations (
  id smallint primary key default 1 check (id = 1),
  line_channel_token text,
  line_target_id text,
  updated_at timestamptz not null default now()
);

insert into public.store_integrations (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.daily_closings (
  id uuid primary key default gen_random_uuid(),
  closing_date date not null unique,
  opening_cash numeric(12,2) not null default 0,
  cash_sales numeric(12,2) not null default 0,
  transfer_sales numeric(12,2) not null default 0,
  cash_expenses numeric(12,2) not null default 0,
  expected_cash numeric(12,2) not null default 0,
  actual_cash numeric(12,2) not null default 0,
  cash_diff numeric(12,2) not null default 0,
  note text,
  line_sent boolean not null default false,
  closed_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_daily_closings_date on public.daily_closings (closing_date desc);

grant select, insert, update, delete on public.store_integrations, public.daily_closings to authenticated, service_role;

alter table public.store_integrations enable row level security;
alter table public.daily_closings enable row level security;

drop policy if exists store_integrations_select_owner on public.store_integrations;
create policy store_integrations_select_owner on public.store_integrations
  for select to authenticated
  using ((select private.is_owner()));

drop policy if exists store_integrations_insert_owner on public.store_integrations;
create policy store_integrations_insert_owner on public.store_integrations
  for insert to authenticated
  with check ((select private.is_owner()));

drop policy if exists store_integrations_update_owner on public.store_integrations;
create policy store_integrations_update_owner on public.store_integrations
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

drop policy if exists daily_closings_select_owner on public.daily_closings;
create policy daily_closings_select_owner on public.daily_closings
  for select to authenticated
  using ((select private.is_owner()));

drop policy if exists daily_closings_insert_owner on public.daily_closings;
create policy daily_closings_insert_owner on public.daily_closings
  for insert to authenticated
  with check ((select private.is_owner()));

drop policy if exists daily_closings_update_owner on public.daily_closings;
create policy daily_closings_update_owner on public.daily_closings
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- Update create_pos_sale to snapshot products.cost_price into sale_items.unit_cost
create or replace function public.create_pos_sale(
  p_items jsonb,
  p_discount numeric,
  p_payment_method text,
  p_cash_received numeric default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_item record;
  v_product record;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := greatest(coalesce(p_discount, 0), 0);
  v_total numeric(12,2);
  v_change numeric(12,2) := null;
  v_sale_id uuid;
  v_receipt_no text;
  v_seq bigint;
begin
  if v_user_id is null or not (select private.is_active_member()) then
    raise exception 'ไม่มีสิทธิ์ใช้งานระบบ';
  end if;

  if p_payment_method not in ('cash', 'transfer') then
    raise exception 'รูปแบบการชำระเงินไม่ถูกต้อง';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'กรุณาเลือกสินค้าอย่างน้อย 1 รายการ';
  end if;

  for v_item in
    select
      (x->>'product_id')::uuid as product_id,
      sum((x->>'qty')::integer) as total_qty
    from jsonb_array_elements(p_items) as x
    group by (x->>'product_id')::uuid
    order by (x->>'product_id')::uuid
  loop
    if v_item.total_qty <= 0 then
      raise exception 'จำนวนสินค้าต้องมากกว่า 0';
    end if;

    select id, name, stock_qty, is_active
    into v_product
    from public.products
    where id = v_item.product_id
    for update;

    if not found or not v_product.is_active then
      raise exception 'ไม่พบสินค้าหรือสินค้าถูกปิดใช้งาน';
    end if;

    if v_product.stock_qty < v_item.total_qty then
      raise exception 'สินค้า "%" คงเหลือไม่พอ (เหลือ % ชิ้น)', v_product.name, v_product.stock_qty;
    end if;
  end loop;

  for v_item in
    select
      (x->>'product_id')::uuid as product_id,
      (x->>'qty')::integer as qty,
      (x->>'unit_price')::numeric(12,2) as unit_price
    from jsonb_array_elements(p_items) as x
  loop
    if v_item.unit_price < 0 then
      raise exception 'ราคาสินค้าต้องไม่ติดลบ';
    end if;
    v_subtotal := v_subtotal + (v_item.qty * v_item.unit_price);
  end loop;

  if v_discount > v_subtotal then
    v_discount := v_subtotal;
  end if;

  v_total := v_subtotal - v_discount;

  if p_payment_method = 'cash' then
    if p_cash_received is null or p_cash_received < v_total then
      raise exception 'ยอดเงินสดที่รับมาน้อยกว่ายอดชำระ';
    end if;
    v_change := p_cash_received - v_total;
  end if;

  v_seq := nextval('public.receipt_seq');
  v_receipt_no := 'INV-' || to_char(now() at time zone 'Asia/Bangkok', 'YYYYMMDD') || '-' || lpad((v_seq % 10000)::text, 4, '0');

  insert into public.sales (
    receipt_no, subtotal, discount, total, payment_method,
    cash_received, change_amount, status, note, sold_by
  )
  values (
    v_receipt_no, v_subtotal, v_discount, v_total, p_payment_method,
    case when p_payment_method = 'cash' then p_cash_received else null end,
    v_change, 'completed', nullif(trim(coalesce(p_note, '')), ''), v_user_id
  )
  returning id into v_sale_id;

  for v_item in
    select
      (x->>'product_id')::uuid as product_id,
      (x->>'qty')::integer as qty,
      (x->>'unit_price')::numeric(12,2) as unit_price
    from jsonb_array_elements(p_items) as x
  loop
    select id, name, stock_qty, cost_price
    into v_product
    from public.products
    where id = v_item.product_id;

    insert into public.sale_items (
      sale_id, product_id, product_name, qty, unit_price, unit_cost, line_total
    )
    values (
      v_sale_id, v_product.id, v_product.name, v_item.qty, v_item.unit_price,
      coalesce(v_product.cost_price, 0), v_item.qty * v_item.unit_price
    );

    update public.products
    set stock_qty = stock_qty - v_item.qty,
        updated_at = now()
    where id = v_product.id;

    insert into public.stock_movements (
      product_id, type, qty_change, qty_before, qty_after,
      note, reference_sale_id, created_by
    )
    values (
      v_product.id, 'sale', -v_item.qty, v_product.stock_qty, v_product.stock_qty - v_item.qty,
      'ขายหน้าร้าน ' || v_receipt_no, v_sale_id, v_user_id
    );
  end loop;

  if v_total > 0 then
    insert into public.transactions (
      type, category, amount, payment_method, occurred_at,
      note, reference_sale_id, is_auto, created_by
    )
    values (
      'income', 'ขายหน้าร้าน', v_total, p_payment_method, now(),
      'บิล ' || v_receipt_no, v_sale_id, true, v_user_id
    );
  end if;

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'receipt_no', v_receipt_no,
    'total', v_total,
    'change_amount', coalesce(v_change, 0)
  );
end;
$$;
