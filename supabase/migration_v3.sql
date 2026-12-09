-- ============================================================================
-- the prow (ClothPOS) v3 Migration
-- ============================================================================
-- รันไฟล์นี้ 1 ครั้งใน Supabase SQL Editor เพื่ออัปเกรดฐานข้อมูลให้รองรับ:
-- 1) จ่ายผสม (Split Payment: เงินสด + โอน ในบิลเดียว)
-- 2) ส่งสรุปยอดเข้า LINE อัตโนมัติ (auto_line_summary_enabled, last_auto_summary_at)
-- 3) แนบรูปบิลรายจ่ายแบบ Private เฉพาะเจ้าของร้าน (transactions.receipt_path + bucket expense-receipts)
-- 4) Index สำหรับเช็คสินค้าค้างสต็อก (Dead Stock > 30 วัน)
-- ============================================================================

-- 1. Split Payment columns & check constraint on public.sales
alter table public.sales
  drop constraint if exists sales_payment_method_check;

alter table public.sales
  add constraint sales_payment_method_check
  check (payment_method in ('cash', 'transfer', 'split'));

alter table public.sales
  add column if not exists cash_amount numeric(12,2) check (cash_amount >= 0),
  add column if not exists transfer_amount numeric(12,2) check (transfer_amount >= 0);

update public.sales
set
  cash_amount = case when payment_method = 'cash' then total else 0 end,
  transfer_amount = case when payment_method = 'transfer' then total else 0 end
where cash_amount is null
  and transfer_amount is null;

-- Drop old 5-arg overload to avoid RPC ambiguity, then create 6-arg version
drop function if exists public.create_pos_sale(jsonb, numeric, text, numeric, text);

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
    -- split payment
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

revoke execute on function public.create_pos_sale(jsonb, numeric, text, numeric, text, numeric) from PUBLIC, anon;
grant execute on function public.create_pos_sale(jsonb, numeric, text, numeric, text, numeric) to authenticated;

-- 2. Auto LINE Summary columns on public.store_integrations
alter table public.store_integrations
  add column if not exists auto_line_summary_enabled boolean not null default false,
  add column if not exists last_auto_summary_at timestamptz;

-- 3. Expense receipt attachment on public.transactions + Private Bucket
alter table public.transactions
  add column if not exists receipt_path text;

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

-- 4. Index for 30-day Dead Stock check
create index if not exists idx_stock_movements_type_created
  on public.stock_movements (type, created_at desc);
