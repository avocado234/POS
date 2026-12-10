-- ============================================================================
-- ClothPOS — Supabase PostgreSQL Schema, RLS Policies & Atomic RPC Functions
-- ============================================================================
-- รันไฟล์นี้ใน Supabase SQL Editor เพียงครั้งเดียวเพื่อสร้างตาราง สิทธิ์ (RLS)
-- ฟังก์ชัน Atomic สำหรับ POS / เช็คสต็อก และ Storage Bucket สำหรับรูปสินค้า
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Private Schema & Security Definer Helpers
-- ----------------------------------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null,
  role text not null check (role in ('owner', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id smallint primary key default 1 check (id = 1),
  store_name text not null default 'ร้านเสื้อผ้าของฉัน',
  promptpay_id text,
  promptpay_name text,
  bank_qr_url text,
  updated_at timestamptz not null default now()
);

insert into public.store_settings (id, store_name)
values (1, 'ร้านเสื้อผ้าของฉัน')
on conflict (id) do nothing;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_price numeric(12,2) not null check (default_price >= 0),
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  image_url text,
  color_tag text not null default '#334155',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  label text not null,
  stock_qty integer not null default 0 check (stock_qty >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  price_override numeric(12,2) check (price_override >= 0),
  cost_override numeric(12,2) check (cost_override >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, label)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null check (total >= 0),
  payment_method text not null check (payment_method in ('cash', 'transfer', 'split')),
  cash_amount numeric(12,2) check (cash_amount >= 0),
  transfer_amount numeric(12,2) check (transfer_amount >= 0),
  cash_received numeric(12,2),
  change_amount numeric(12,2),
  status text not null default 'completed' check (status in ('completed', 'voided')),
  note text,
  sold_by uuid not null references public.profiles(id),
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid references public.product_variants(id) on delete set null,
  variant_label text,
  product_name text not null,
  qty integer not null check (qty > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  line_total numeric(12,2) not null check (line_total >= 0)
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  variant_label text,
  type text not null check (type in ('stock_in', 'sale', 'audit_adjust', 'void_return')),
  qty_change integer not null,
  qty_before integer not null,
  qty_after integer not null,
  note text,
  reference_sale_id uuid references public.sales(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income', 'expense')),
  category text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash', 'transfer')),
  occurred_at timestamptz not null default now(),
  note text,
  receipt_path text,
  reference_sale_id uuid references public.sales(id) on delete set null,
  reference_movement_id uuid references public.stock_movements(id) on delete set null,
  is_auto boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create sequence if not exists public.receipt_seq start 1;

create table if not exists public.store_integrations (
  id smallint primary key default 1 check (id = 1),
  line_channel_token text,
  line_target_id text,
  auto_line_summary_enabled boolean not null default false,
  last_auto_summary_at timestamptz,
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

-- Ensure authenticated & service_role have explicit table/sequence privileges
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Indexes (Foreign Keys & Frequent Filter/Sort Columns)
-- ----------------------------------------------------------------------------
create index if not exists idx_profiles_role_active on public.profiles (role, is_active);
create index if not exists idx_products_active_name on public.products (is_active, name);
create index if not exists idx_product_variants_product_active on public.product_variants (product_id, is_active, sort_order);
create index if not exists idx_sales_created_at on public.sales (created_at desc);
create index if not exists idx_sales_sold_by on public.sales (sold_by);
create index if not exists idx_sale_items_sale_id on public.sale_items (sale_id);
create index if not exists idx_sale_items_product_id on public.sale_items (product_id);
create index if not exists idx_stock_movements_product_created on public.stock_movements (product_id, created_at desc);
create index if not exists idx_stock_movements_type_created on public.stock_movements (type, created_at desc);
create index if not exists idx_stock_movements_sale on public.stock_movements (reference_sale_id);
create index if not exists idx_transactions_occurred_at on public.transactions (occurred_at desc);
create index if not exists idx_transactions_type_occurred on public.transactions (type, occurred_at desc);
create index if not exists idx_transactions_ref_sale on public.transactions (reference_sale_id);

-- ----------------------------------------------------------------------------
-- 4. Role Check Functions (Private Schema)
-- ----------------------------------------------------------------------------
create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
  );
$$;

create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'owner'
      and is_active = true
  );
$$;

revoke execute on function private.is_active_member() from PUBLIC, anon;
grant execute on function private.is_active_member() to authenticated;

revoke execute on function private.is_owner() from PUBLIC, anon;
grant execute on function private.is_owner() to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.store_settings enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.transactions enable row level security;

-- Profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id or (select private.is_owner()));

drop policy if exists profiles_update_owner on public.profiles;
create policy profiles_update_owner on public.profiles
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- Store Settings
drop policy if exists store_settings_select on public.store_settings;
create policy store_settings_select on public.store_settings
  for select to authenticated
  using ((select private.is_active_member()));

drop policy if exists store_settings_update on public.store_settings;
create policy store_settings_update on public.store_settings
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- Products
drop policy if exists products_select on public.products;
create policy products_select on public.products
  for select to authenticated
  using ((select private.is_active_member()));

drop policy if exists products_insert on public.products;
create policy products_insert on public.products
  for insert to authenticated
  with check ((select private.is_active_member()));

drop policy if exists products_update on public.products;
create policy products_update on public.products
  for update to authenticated
  using ((select private.is_active_member()))
  with check ((select private.is_active_member()));

drop policy if exists products_delete_owner on public.products;
create policy products_delete_owner on public.products
  for delete to authenticated
  using ((select private.is_owner()));

-- Sales & Sale Items (Read for active members, mutations via RPCs)
drop policy if exists sales_select on public.sales;
create policy sales_select on public.sales
  for select to authenticated
  using ((select private.is_active_member()));

drop policy if exists sale_items_select on public.sale_items;
create policy sale_items_select on public.sale_items
  for select to authenticated
  using ((select private.is_active_member()));

-- Stock Movements (Read for active members, mutations via RPCs)
drop policy if exists stock_movements_select on public.stock_movements;
create policy stock_movements_select on public.stock_movements
  for select to authenticated
  using ((select private.is_active_member()));

-- Transactions (OWNER ONLY — staff cannot read or write financials)
drop policy if exists transactions_select_owner on public.transactions;
create policy transactions_select_owner on public.transactions
  for select to authenticated
  using ((select private.is_owner()));

drop policy if exists transactions_insert_owner on public.transactions;
create policy transactions_insert_owner on public.transactions
  for insert to authenticated
  with check ((select private.is_owner()));

drop policy if exists transactions_update_owner on public.transactions;
create policy transactions_update_owner on public.transactions
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

drop policy if exists transactions_delete_owner on public.transactions;
create policy transactions_delete_owner on public.transactions
  for delete to authenticated
  using ((select private.is_owner()));

-- ----------------------------------------------------------------------------
-- 6. Atomic RPC Functions
-- ----------------------------------------------------------------------------

-- 6.1 Create POS Sale
create or replace function public.create_pos_sale(
  p_items jsonb,
  p_discount numeric,
  p_payment_method text,
  p_cash_received numeric default null,
  p_note text default null,
  p_transfer_amount numeric default null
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
  v_cash_amount numeric(12,2) := 0;
  v_transfer_amount numeric(12,2) := 0;
  v_cash_received numeric(12,2) := null;
  v_change numeric(12,2) := null;
  v_sale_id uuid;
  v_receipt_no text;
  v_seq bigint;
begin
  if v_user_id is null or not (select private.is_active_member()) then
    raise exception 'ไม่มีสิทธิ์ใช้งานระบบ';
  end if;

  if p_payment_method not in ('cash', 'transfer', 'split') then
    raise exception 'รูปแบบการชำระเงินไม่ถูกต้อง';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'กรุณาเลือกสินค้าอย่างน้อย 1 รายการ';
  end if;

  -- Lock products in deterministic order to avoid deadlocks and verify stock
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

  -- Compute subtotal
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
    v_cash_amount := v_total;
    v_transfer_amount := 0;
    if p_cash_received is null or p_cash_received < v_total then
      raise exception 'ยอดเงินสดที่รับมาน้อยกว่ายอดชำระ';
    end if;
    v_cash_received := p_cash_received;
    v_change := p_cash_received - v_total;
  elsif p_payment_method = 'transfer' then
    v_cash_amount := 0;
    v_transfer_amount := v_total;
  else
    if p_transfer_amount is null or p_transfer_amount <= 0 or p_transfer_amount >= v_total then
      raise exception 'ยอดโอนสำหรับจ่ายผสมต้องมากกว่า 0 และน้อยกว่ายอดสุทธิ';
    end if;
    v_transfer_amount := round(p_transfer_amount, 2);
    v_cash_amount := v_total - v_transfer_amount;
    if p_cash_received is null or p_cash_received < v_cash_amount then
      raise exception 'ยอดเงินสดที่รับมาน้อยกว่าส่วนเงินสดที่ต้องจ่าย';
    end if;
    v_cash_received := p_cash_received;
    v_change := p_cash_received - v_cash_amount;
  end if;

  v_seq := nextval('public.receipt_seq');
  v_receipt_no := 'INV-' || to_char(now() at time zone 'Asia/Bangkok', 'YYYYMMDD') || '-' || lpad((v_seq % 10000)::text, 4, '0');

  insert into public.sales (
    receipt_no, subtotal, discount, total, payment_method,
    cash_amount, transfer_amount,
    cash_received, change_amount, status, note, sold_by
  )
  values (
    v_receipt_no, v_subtotal, v_discount, v_total, p_payment_method,
    v_cash_amount, v_transfer_amount,
    v_cash_received, v_change, 'completed', nullif(trim(coalesce(p_note, '')), ''), v_user_id
  )
  returning id into v_sale_id;

  -- Insert sale_items, deduct stock, and record stock_movements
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

  -- Record automatic income transaction(s)
  if p_payment_method = 'split' then
    if v_cash_amount > 0 then
      insert into public.transactions (
        type, category, amount, payment_method, occurred_at,
        note, reference_sale_id, is_auto, created_by
      )
      values (
        'income', 'ขายหน้าร้าน', v_cash_amount, 'cash', now(),
        'บิล ' || v_receipt_no || ' (เงินสด)', v_sale_id, true, v_user_id
      );
    end if;
    if v_transfer_amount > 0 then
      insert into public.transactions (
        type, category, amount, payment_method, occurred_at,
        note, reference_sale_id, is_auto, created_by
      )
      values (
        'income', 'ขายหน้าร้าน', v_transfer_amount, 'transfer', now(),
        'บิล ' || v_receipt_no || ' (โอน)', v_sale_id, true, v_user_id
      );
    end if;
  elsif v_total > 0 then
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
    'cash_amount', v_cash_amount,
    'transfer_amount', v_transfer_amount,
    'change_amount', coalesce(v_change, 0)
  );
end;
$$;

-- 6.2 Void POS Sale (Owner Only)
create or replace function public.void_pos_sale(
  p_sale_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_sale record;
  v_item record;
  v_product record;
begin
  if v_user_id is null or not (select private.is_owner()) then
    raise exception 'เฉพาะเจ้าของร้านเท่านั้นที่ยกเลิกบิลได้';
  end if;

  select * into v_sale
  from public.sales
  where id = p_sale_id
  for update;

  if not found then
    raise exception 'ไม่พบบิลขาย';
  end if;

  if v_sale.status = 'voided' then
    raise exception 'บิลนี้ถูกยกเลิกไปแล้ว';
  end if;

  update public.sales
  set status = 'voided',
      voided_by = v_user_id,
      voided_at = now(),
      note = coalesce(nullif(trim(coalesce(p_reason, '')), ''), note)
  where id = p_sale_id;

  -- Restore stock in deterministic product order
  for v_item in
    select product_id, sum(qty) as qty
    from public.sale_items
    where sale_id = p_sale_id
    group by product_id
    order by product_id
  loop
    select id, stock_qty into v_product
    from public.products
    where id = v_item.product_id
    for update;

    if found then
      update public.products
      set stock_qty = stock_qty + v_item.qty,
          updated_at = now()
      where id = v_product.id;

      insert into public.stock_movements (
        product_id, type, qty_change, qty_before, qty_after,
        note, reference_sale_id, created_by
      )
      values (
        v_product.id, 'void_return', v_item.qty, v_product.stock_qty, v_product.stock_qty + v_item.qty,
        'คืนสต็อกจากยกเลิกบิล ' || v_sale.receipt_no, p_sale_id, v_user_id
      );
    end if;
  end loop;

  -- Remove auto income transaction linked to this sale
  delete from public.transactions
  where reference_sale_id = p_sale_id
    and is_auto = true;

  return jsonb_build_object('sale_id', p_sale_id, 'receipt_no', v_sale.receipt_no);
end;
$$;

-- 6.3 Record Stock In
create or replace function public.record_stock_in(
  p_product_id uuid,
  p_qty integer,
  p_total_cost numeric default 0,
  p_record_expense boolean default false,
  p_payment_method text default 'cash',
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_product record;
  v_movement_id uuid;
begin
  if v_user_id is null or not (select private.is_active_member()) then
    raise exception 'ไม่มีสิทธิ์ใช้งานระบบ';
  end if;

  if p_qty is null or p_qty <= 0 then
    raise exception 'จำนวนรับเข้าต้องมากกว่า 0';
  end if;

  if p_payment_method not in ('cash', 'transfer') then
    raise exception 'รูปแบบการชำระเงินไม่ถูกต้อง';
  end if;

  select id, name, stock_qty into v_product
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'ไม่พบสินค้า';
  end if;

  update public.products
  set stock_qty = stock_qty + p_qty,
      updated_at = now()
  where id = v_product.id;

  insert into public.stock_movements (
    product_id, type, qty_change, qty_before, qty_after,
    note, created_by
  )
  values (
    v_product.id, 'stock_in', p_qty, v_product.stock_qty, v_product.stock_qty + p_qty,
    coalesce(nullif(trim(coalesce(p_note, '')), ''), 'รับของเข้า +' || p_qty || ' ชิ้น'),
    v_user_id
  )
  returning id into v_movement_id;

  -- Only owner can auto-record purchase expense
  if (select private.is_owner()) and coalesce(p_record_expense, false) and coalesce(p_total_cost, 0) > 0 then
    insert into public.transactions (
      type, category, amount, payment_method, occurred_at,
      note, reference_movement_id, is_auto, created_by
    )
    values (
      'expense', 'ซื้อสินค้าเข้าร้าน', p_total_cost, p_payment_method, now(),
      'รับของเข้า: ' || v_product.name || ' (' || p_qty || ' ชิ้น)',
      v_movement_id, true, v_user_id
    );
  end if;

  return jsonb_build_object(
    'movement_id', v_movement_id,
    'qty_after', v_product.stock_qty + p_qty
  );
end;
$$;

-- 6.4 Record Stock Audit
create or replace function public.record_stock_audit(
  p_product_id uuid,
  p_actual_qty integer,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_product record;
  v_diff integer;
  v_movement_id uuid;
begin
  if v_user_id is null or not (select private.is_active_member()) then
    raise exception 'ไม่มีสิทธิ์ใช้งานระบบ';
  end if;

  if p_actual_qty is null or p_actual_qty < 0 then
    raise exception 'จำนวนที่นับได้ต้องไม่ติดลบ';
  end if;

  select id, name, stock_qty into v_product
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'ไม่พบสินค้า';
  end if;

  v_diff := p_actual_qty - v_product.stock_qty;

  update public.products
  set stock_qty = p_actual_qty,
      updated_at = now()
  where id = v_product.id;

  insert into public.stock_movements (
    product_id, type, qty_change, qty_before, qty_after,
    note, created_by
  )
  values (
    v_product.id, 'audit_adjust', v_diff, v_product.stock_qty, p_actual_qty,
    coalesce(nullif(trim(coalesce(p_note, '')), ''), 'เช็คสต็อกจริง (ระบบ ' || v_product.stock_qty || ' → จริง ' || p_actual_qty || ')'),
    v_user_id
  )
  returning id into v_movement_id;

  return jsonb_build_object(
    'movement_id', v_movement_id,
    'qty_before', v_product.stock_qty,
    'qty_after', p_actual_qty,
    'qty_change', v_diff
  );
end;
$$;

revoke execute on function public.create_pos_sale(jsonb, numeric, text, numeric, text, numeric) from PUBLIC, anon;
grant execute on function public.create_pos_sale(jsonb, numeric, text, numeric, text, numeric) to authenticated;

revoke execute on function public.void_pos_sale(uuid, text) from PUBLIC, anon;
grant execute on function public.void_pos_sale(uuid, text) to authenticated;

revoke execute on function public.record_stock_in(uuid, integer, numeric, boolean, text, text) from PUBLIC, anon;
grant execute on function public.record_stock_in(uuid, integer, numeric, boolean, text, text) to authenticated;

revoke execute on function public.record_stock_audit(uuid, integer, text) from PUBLIC, anon;
grant execute on function public.record_stock_audit(uuid, integer, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. Supabase Storage Bucket for Product Images
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists product_images_public_read on storage.objects;
create policy product_images_public_read on storage.objects
  for select to public
  using (bucket_id = 'product-images');

drop policy if exists product_images_auth_insert on storage.objects;
create policy product_images_auth_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select private.is_active_member()));

drop policy if exists product_images_auth_update on storage.objects;
create policy product_images_auth_update on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and (select private.is_active_member()));

-- ----------------------------------------------------------------------------
-- 8. Private Storage Bucket for Expense Receipts (Owner Only)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('expense-receipts', 'expense-receipts', false)
on conflict (id) do nothing;

drop policy if exists expense_receipts_owner_select on storage.objects;
create policy expense_receipts_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'expense-receipts' and (select private.is_owner()));

drop policy if exists expense_receipts_owner_insert on storage.objects;
create policy expense_receipts_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'expense-receipts' and (select private.is_owner()));

drop policy if exists expense_receipts_owner_update on storage.objects;
create policy expense_receipts_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'expense-receipts' and (select private.is_owner()));

drop policy if exists expense_receipts_owner_delete on storage.objects;
create policy expense_receipts_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'expense-receipts' and (select private.is_owner()));
