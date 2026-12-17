-- Private customer order lookup using the order's short reference and phone.
-- Run after schema.sql and secure-auth-migration.sql.
create or replace function public.customer_order_status(
  p_order_reference text,
  p_phone text
)
returns table(order_reference text, status text, status_at timestamptz, payment_status text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select right(upper(o.id), 12), o.status, o.status_at, o.payment_status
  from public.orders as o
  where right(upper(o.id), 12) = right(regexp_replace(upper(trim(coalesce(p_order_reference, ''))), '[^A-Z0-9]', '', 'g'), 12)
    and regexp_replace(coalesce(o.phone, ''), '[^0-9]', '', 'g') = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
    and length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) >= 9
  order by o.at desc
  limit 1;
$$;

revoke all on function public.customer_order_status(text, text) from public;
grant execute on function public.customer_order_status(text, text) to anon, authenticated;
