-- Bring an existing Clever Kitimoto orders table up to date with the menu.
-- Safe to run repeatedly; existing customer orders are preserved.

begin;

alter table public.orders
  add column if not exists service_fee numeric not null default 0,
  add column if not exists total numeric not null default 0,
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_reference text,
  add column if not exists payment_checkout_url text,
  add column if not exists payment_session_created_at timestamptz,
  add column if not exists branch_id text,
  add column if not exists branch_name text;

notify pgrst, 'reload schema';

commit;
