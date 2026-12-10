-- ============================================================================
-- the prow (ClothPOS) v4 Migration
-- ============================================================================
-- รันไฟล์นี้ 1 ครั้งใน Supabase SQL Editor เพื่ออัปเกรดฐานข้อมูลให้รองรับ:
-- 1) ตัวเลือกสินค้า / ไซส์ / สี แบบยืดหยุ่น (public.product_variants)
-- 2) ประวัติการใช้งานพนักงานแบบลบ/แก้ไม่ได้ (public.audit_logs — เฉพาะเจ้าของร้าน)
-- 3) อัปเดต RPC ทั้ง 4 ตัวให้ตัด/คืนสต็อกระดับไซส์-สี + บันทึก Audit Log อัตโนมัติ
-- ============================================================================

-- 1. Product Variants Table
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

create index if not exists idx_product_variants_product_active
  on public.product_variants (product_id, is_active, sort_order);

grant select, insert, update, delete on public.product_variants to authenticated, service_role;

alter table public.product_variants enable row level security;

drop policy if exists product_variants_select on public.product_variants;
create policy product_variants_select on public.product_variants
  for select to authenticated
  using ((select private.is_active_member()));

drop policy if exists product_variants_insert on public.product_variants;
create policy product_variants_insert on public.product_variants
  for insert to authenticated
  with check ((select private.is_active_member()));

drop policy if exists product_variants_update on public.product_variants;
create policy product_variants_update on public.product_variants
  for update to authenticated
  using ((select private.is_active_member()))
  with check ((select private.is_active_member()));

drop policy if exists product_variants_delete_owner on public.product_variants;
create policy product_variants_delete_owner on public.product_variants
  for delete to authenticated
  using ((select private.is_owner()));

-- 2. Variant references on sale_items & stock_movements
alter table public.sale_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_label text;

alter table public.stock_movements
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_label text;

-- 3. Immutable Audit Logs Table (Owner-only SELECT, Active Member INSERT, NO UPDATE/DELETE)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at
  on public.audit_logs (created_at desc);

create index if not exists idx_audit_logs_action_created
  on public.audit_logs (action, created_at desc);

grant select, insert on public.audit_logs to authenticated, service_role;

alter table public.audit_logs enable row level security;

drop policy if exists audit_logs_select_owner on public.audit_logs;
create policy audit_logs_select_owner on public.audit_logs
  for select to authenticated
  using ((select private.is_owner()));

drop policy if exists audit_logs_insert_member on public.audit_logs;
create policy audit_logs_insert_member on public.audit_logs
  for insert to authenticated
  with check ((select private.is_active_member()) and actor_id = (select auth.uid()));

-- 4. Private Audit Log Writer Helper
create or replace function private.write_audit_log(
  p_action text,
  p_summary text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_actor record;
begin
  if v_user_id is null then
    return;
  end if;

  select display_name, role
  into v_actor
  from public.profiles
  where id = v_user_id;

  insert into public.audit_logs (
    actor_id, actor_name, actor_role, action, summary, metadata
  )
  values (
    v_user_id,
    coalesce(v_actor.display_name, 'ไม่ทราบชื่อ'),
    coalesce(v_actor.role, 'staff'),
    p_action,
    p_summary,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke execute on function private.write_audit_log(text, text, jsonb) from PUBLIC, anon;
grant execute on function private.write_audit_log(text, text, jsonb) to authenticated;

-- 5. Update Atomic RPCs (Variant-aware + Auto Audit Logging)

-- 5.1 Create POS Sale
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
  v_variant record;
  v_has_variants boolean;
  v_expected_price numeric(12,2);
  v_unit_cost numeric(12,2);
  v_variant_label text;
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

  -- Lock products/variants in deterministic order and verify stock
  for v_item in
    select
      (x->>'product_id')::uuid as product_id,
      nullif(x->>'variant_id', '')::uuid as variant_id,
      sum((x->>'qty')::integer) as total_qty
    from jsonb_array_elements(p_items) as x
    group by (x->>'product_id')::uuid, nullif(x->>'variant_id', '')::uuid
    order by (x->>'product_id')::uuid, nullif(x->>'variant_id', '')::uuid nulls first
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

    if v_item.variant_id is not null then
      select id, product_id, label, stock_qty, is_active
      into v_variant
      from public.product_variants
      where id = v_item.variant_id
        and product_id = v_item.product_id
      for update;

      if not found or not v_variant.is_active then
        raise exception 'ไม่พบตัวเลือกไซส์/สีของสินค้า "%"', v_product.name;
      end if;

      if v_variant.stock_qty < v_item.total_qty then
        raise exception 'สินค้า "% (%)" คงเหลือไม่พอ (เหลือ % ชิ้น)', v_product.name, v_variant.label, v_variant.stock_qty;
      end if;
    else
      select exists (
        select 1
        from public.product_variants
        where product_id = v_item.product_id
          and is_active = true
      ) into v_has_variants;

      if v_has_variants then
        raise exception 'กรุณาเลือกไซส์/สีของสินค้า "%"', v_product.name;
      end if;

      if v_product.stock_qty < v_item.total_qty then
        raise exception 'สินค้า "%" คงเหลือไม่พอ (เหลือ % ชิ้น)', v_product.name, v_product.stock_qty;
      end if;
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

  -- Insert sale_items, deduct stock, sync parent stock, record stock_movements & price overrides
  for v_item in
    select
      (x->>'product_id')::uuid as product_id,
      nullif(x->>'variant_id', '')::uuid as variant_id,
      (x->>'qty')::integer as qty,
      (x->>'unit_price')::numeric(12,2) as unit_price
    from jsonb_array_elements(p_items) as x
  loop
    select id, name, stock_qty, default_price, cost_price
    into v_product
    from public.products
    where id = v_item.product_id;

    if v_item.variant_id is not null then
      select id, label, stock_qty, price_override, cost_override
      into v_variant
      from public.product_variants
      where id = v_item.variant_id;

      v_variant_label := v_variant.label;
      v_expected_price := coalesce(v_variant.price_override, v_product.default_price);
      v_unit_cost := coalesce(v_variant.cost_override, v_product.cost_price, 0);

      update public.product_variants
      set stock_qty = stock_qty - v_item.qty,
          updated_at = now()
      where id = v_variant.id;

      update public.products
      set stock_qty = (
            select coalesce(sum(stock_qty), 0)
            from public.product_variants
            where product_id = v_product.id
              and is_active = true
          ),
          updated_at = now()
      where id = v_product.id;

      insert into public.stock_movements (
        product_id, variant_id, variant_label, type, qty_change, qty_before, qty_after,
        note, reference_sale_id, created_by
      )
      values (
        v_product.id, v_variant.id, v_variant_label, 'sale', -v_item.qty,
        v_variant.stock_qty, v_variant.stock_qty - v_item.qty,
        'ขายหน้าร้าน ' || v_receipt_no || ' (' || v_variant_label || ')', v_sale_id, v_user_id
      );
    else
      v_variant_label := null;
      v_expected_price := v_product.default_price;
      v_unit_cost := coalesce(v_product.cost_price, 0);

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
    end if;

    insert into public.sale_items (
      sale_id, product_id, variant_id, variant_label, product_name,
      qty, unit_price, unit_cost, line_total
    )
    values (
      v_sale_id, v_product.id, v_item.variant_id, v_variant_label, v_product.name,
      v_item.qty, v_item.unit_price, v_unit_cost, v_item.qty * v_item.unit_price
    );

    if v_item.unit_price <> v_expected_price then
      perform private.write_audit_log(
        'sale_price_override',
        'แก้ราคา ' || v_product.name || coalesce(' (' || v_variant_label || ')', '') ||
        ' ฿' || v_expected_price || ' → ฿' || v_item.unit_price || ' (' || v_receipt_no || ')',
        jsonb_build_object(
          'sale_id', v_sale_id,
          'receipt_no', v_receipt_no,
          'product_id', v_product.id,
          'variant_id', v_item.variant_id,
          'expected_price', v_expected_price,
          'sold_price', v_item.unit_price,
          'qty', v_item.qty
        )
      );
    end if;
  end loop;

  if v_discount > 0 then
    perform private.write_audit_log(
      'sale_discount',
      'ลดราคาท้ายบิล ' || v_receipt_no || ' −฿' || v_discount,
      jsonb_build_object(
        'sale_id', v_sale_id,
        'receipt_no', v_receipt_no,
        'discount', v_discount,
        'total', v_total
      )
    );
  end if;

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

-- 5.2 Void POS Sale (Owner Only)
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
  v_variant record;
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

  -- Restore stock in deterministic order
  for v_item in
    select product_id, variant_id, max(variant_label) as variant_label, sum(qty) as qty
    from public.sale_items
    where sale_id = p_sale_id
    group by product_id, variant_id
    order by product_id, variant_id nulls first
  loop
    select id, stock_qty into v_product
    from public.products
    where id = v_item.product_id
    for update;

    if found then
      if v_item.variant_id is not null then
        select id, stock_qty, label into v_variant
        from public.product_variants
        where id = v_item.variant_id
        for update;

        if found then
          update public.product_variants
          set stock_qty = stock_qty + v_item.qty,
              updated_at = now()
          where id = v_variant.id;

          update public.products
          set stock_qty = (
                select coalesce(sum(stock_qty), 0)
                from public.product_variants
                where product_id = v_product.id
                  and is_active = true
              ),
              updated_at = now()
          where id = v_product.id;

          insert into public.stock_movements (
            product_id, variant_id, variant_label, type, qty_change, qty_before, qty_after,
            note, reference_sale_id, created_by
          )
          values (
            v_product.id, v_variant.id, coalesce(v_item.variant_label, v_variant.label),
            'void_return', v_item.qty, v_variant.stock_qty, v_variant.stock_qty + v_item.qty,
            'คืนสต็อกจากยกเลิกบิล ' || v_sale.receipt_no || ' (' || coalesce(v_item.variant_label, v_variant.label) || ')',
            p_sale_id, v_user_id
          );
        end if;
      else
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
    end if;
  end loop;

  delete from public.transactions
  where reference_sale_id = p_sale_id
    and is_auto = true;

  perform private.write_audit_log(
    'sale_void',
    'ยกเลิกบิล ' || v_sale.receipt_no || ' (฿' || v_sale.total || ')',
    jsonb_build_object(
      'sale_id', p_sale_id,
      'receipt_no', v_sale.receipt_no,
      'total', v_sale.total,
      'reason', p_reason
    )
  );

  return jsonb_build_object('sale_id', p_sale_id, 'receipt_no', v_sale.receipt_no);
end;
$$;

-- 5.3 Record Stock In (7-arg variant-aware)
drop function if exists public.record_stock_in(uuid, integer, numeric, boolean, text, text);

create or replace function public.record_stock_in(
  p_product_id uuid,
  p_qty integer,
  p_total_cost numeric default 0,
  p_record_expense boolean default false,
  p_payment_method text default 'cash',
  p_note text default null,
  p_variant_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_product record;
  v_variant record;
  v_movement_id uuid;
  v_qty_after integer;
  v_variant_label text := null;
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

  if p_variant_id is not null then
    select id, label, stock_qty into v_variant
    from public.product_variants
    where id = p_variant_id
      and product_id = p_product_id
      and is_active = true
    for update;

    if not found then
      raise exception 'ไม่พบตัวเลือกไซส์/สีของสินค้า';
    end if;

    v_variant_label := v_variant.label;
    v_qty_after := v_variant.stock_qty + p_qty;

    update public.product_variants
    set stock_qty = v_qty_after,
        updated_at = now()
    where id = v_variant.id;

    update public.products
    set stock_qty = (
          select coalesce(sum(stock_qty), 0)
          from public.product_variants
          where product_id = v_product.id
            and is_active = true
        ),
        updated_at = now()
    where id = v_product.id;

    insert into public.stock_movements (
      product_id, variant_id, variant_label, type, qty_change, qty_before, qty_after,
      note, created_by
    )
    values (
      v_product.id, v_variant.id, v_variant_label, 'stock_in', p_qty,
      v_variant.stock_qty, v_qty_after,
      coalesce(nullif(trim(coalesce(p_note, '')), ''), 'รับของเข้า (' || v_variant_label || ') +' || p_qty || ' ชิ้น'),
      v_user_id
    )
    returning id into v_movement_id;
  else
    v_qty_after := v_product.stock_qty + p_qty;

    update public.products
    set stock_qty = v_qty_after,
        updated_at = now()
    where id = v_product.id;

    insert into public.stock_movements (
      product_id, type, qty_change, qty_before, qty_after,
      note, created_by
    )
    values (
      v_product.id, 'stock_in', p_qty, v_product.stock_qty, v_qty_after,
      coalesce(nullif(trim(coalesce(p_note, '')), ''), 'รับของเข้า +' || p_qty || ' ชิ้น'),
      v_user_id
    )
    returning id into v_movement_id;
  end if;

  if (select private.is_owner()) and coalesce(p_record_expense, false) and coalesce(p_total_cost, 0) > 0 then
    insert into public.transactions (
      type, category, amount, payment_method, occurred_at,
      note, reference_movement_id, is_auto, created_by
    )
    values (
      'expense', 'ซื้อสินค้าเข้าร้าน', p_total_cost, p_payment_method, now(),
      'รับของเข้า: ' || v_product.name || coalesce(' (' || v_variant_label || ')', '') || ' (' || p_qty || ' ชิ้น)',
      v_movement_id, true, v_user_id
    );
  end if;

  perform private.write_audit_log(
    'stock_in',
    'รับของเข้า ' || v_product.name || coalesce(' (' || v_variant_label || ')', '') || ' +' || p_qty || ' ตัว',
    jsonb_build_object(
      'product_id', v_product.id,
      'variant_id', p_variant_id,
      'qty', p_qty,
      'qty_after', v_qty_after
    )
  );

  return jsonb_build_object(
    'movement_id', v_movement_id,
    'qty_after', v_qty_after
  );
end;
$$;

revoke execute on function public.record_stock_in(uuid, integer, numeric, boolean, text, text, uuid) from PUBLIC, anon;
grant execute on function public.record_stock_in(uuid, integer, numeric, boolean, text, text, uuid) to authenticated;

-- 5.4 Record Stock Audit (4-arg variant-aware)
drop function if exists public.record_stock_audit(uuid, integer, text);

create or replace function public.record_stock_audit(
  p_product_id uuid,
  p_actual_qty integer,
  p_note text default null,
  p_variant_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_product record;
  v_variant record;
  v_before integer;
  v_diff integer;
  v_movement_id uuid;
  v_variant_label text := null;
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

  if p_variant_id is not null then
    select id, label, stock_qty into v_variant
    from public.product_variants
    where id = p_variant_id
      and product_id = p_product_id
      and is_active = true
    for update;

    if not found then
      raise exception 'ไม่พบตัวเลือกไซส์/สีของสินค้า';
    end if;

    v_variant_label := v_variant.label;
    v_before := v_variant.stock_qty;
    v_diff := p_actual_qty - v_before;

    update public.product_variants
    set stock_qty = p_actual_qty,
        updated_at = now()
    where id = v_variant.id;

    update public.products
    set stock_qty = (
          select coalesce(sum(stock_qty), 0)
          from public.product_variants
          where product_id = v_product.id
            and is_active = true
        ),
        updated_at = now()
    where id = v_product.id;

    insert into public.stock_movements (
      product_id, variant_id, variant_label, type, qty_change, qty_before, qty_after,
      note, created_by
    )
    values (
      v_product.id, v_variant.id, v_variant_label, 'audit_adjust', v_diff, v_before, p_actual_qty,
      coalesce(nullif(trim(coalesce(p_note, '')), ''), 'เช็คสต็อกจริง (' || v_variant_label || ') ' || v_before || ' → ' || p_actual_qty),
      v_user_id
    )
    returning id into v_movement_id;
  else
    v_before := v_product.stock_qty;
    v_diff := p_actual_qty - v_before;

    update public.products
    set stock_qty = p_actual_qty,
        updated_at = now()
    where id = v_product.id;

    insert into public.stock_movements (
      product_id, type, qty_change, qty_before, qty_after,
      note, created_by
    )
    values (
      v_product.id, 'audit_adjust', v_diff, v_before, p_actual_qty,
      coalesce(nullif(trim(coalesce(p_note, '')), ''), 'เช็คสต็อกจริง (ระบบ ' || v_before || ' → จริง ' || p_actual_qty || ')'),
      v_user_id
    )
    returning id into v_movement_id;
  end if;

  perform private.write_audit_log(
    'stock_audit',
    'เช็คสต็อก ' || v_product.name || coalesce(' (' || v_variant_label || ')', '') ||
    ' ' || v_before || ' → ' || p_actual_qty ||
    ' (' || case when v_diff > 0 then '+' || v_diff::text else v_diff::text end || ')',
    jsonb_build_object(
      'product_id', v_product.id,
      'variant_id', p_variant_id,
      'qty_before', v_before,
      'qty_after', p_actual_qty,
      'qty_change', v_diff
    )
  );

  return jsonb_build_object(
    'movement_id', v_movement_id,
    'qty_before', v_before,
    'qty_after', p_actual_qty,
    'qty_change', v_diff
  );
end;
$$;

revoke execute on function public.record_stock_audit(uuid, integer, text, uuid) from PUBLIC, anon;
grant execute on function public.record_stock_audit(uuid, integer, text, uuid) to authenticated;
