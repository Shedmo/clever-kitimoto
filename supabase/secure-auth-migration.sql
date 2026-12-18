-- Secure staff data with Supabase Auth. Run after schema.sql.
-- Set each staff user's role and (for sellers) branch_id in auth.users.raw_app_meta_data
-- from the Supabase SQL editor or trusted server tooling. Never from the browser.

begin;

-- Remove legacy records that may contain plaintext custom-login passwords.
delete from public.app_storage where storage_key = 'cleverKitimotoStaffAccountsV1';

drop policy if exists "orders_public_read" on public.orders;
drop policy if exists "orders_public_insert" on public.orders;
drop policy if exists "orders_public_update" on public.orders;
drop policy if exists "orders_public_delete" on public.orders;
drop policy if exists "sales_public_read" on public.sales;
drop policy if exists "sales_public_insert" on public.sales;
drop policy if exists "sales_public_update" on public.sales;
drop policy if exists "sales_public_delete" on public.sales;
drop policy if exists "app_storage_public_read" on public.app_storage;
drop policy if exists "app_storage_public_insert" on public.app_storage;
drop policy if exists "app_storage_public_update" on public.app_storage;
drop policy if exists "app_storage_public_delete" on public.app_storage;

create or replace function public.staff_role()
returns text language sql stable
as $$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') $$;

create or replace function public.is_staff()
returns boolean language sql stable
as $$ select public.staff_role() in ('admin', 'manager', 'seller') $$;

-- Public customers may submit orders, but only staff can read or modify them.
create policy orders_customer_submit on public.orders for insert to anon, authenticated
  with check (status = 'pending' and payment_status in ('unpaid', 'pending'));
create policy orders_staff_read on public.orders for select to authenticated
  using (public.is_staff() and (public.staff_role() in ('admin', 'manager')
    or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'));
create policy orders_staff_update on public.orders for update to authenticated
  using (public.is_staff() and (public.staff_role() in ('admin', 'manager')
    or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'))
  with check (public.is_staff() and (public.staff_role() in ('admin', 'manager')
    or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'));
create policy orders_admin_delete on public.orders for delete to authenticated
  using (public.staff_role() = 'admin');

create policy sales_staff_read on public.sales for select to authenticated using (public.is_staff()
  and (public.staff_role() in ('admin', 'manager') or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'));
create policy sales_staff_insert on public.sales for insert to authenticated with check (public.is_staff()
  and (public.staff_role() in ('admin', 'manager') or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'));
create policy sales_staff_update on public.sales for update to authenticated
  using (public.is_staff() and (public.staff_role() in ('admin', 'manager') or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'))
  with check (public.is_staff() and (public.staff_role() in ('admin', 'manager') or branch_id = auth.jwt() -> 'app_metadata' ->> 'branch_id'));
create policy sales_admin_delete on public.sales for delete to authenticated using (public.staff_role() = 'admin');

-- The public menu and branch directory are readable by customers. Other records
-- require staff login. Only admins/managers can change shared configuration.
create policy app_storage_public_menu_read on public.app_storage for select to anon, authenticated
  using (storage_key in ('cleverKitimotoMenuV1', 'cleverKitimotoCustomMenusV1', 'cleverKitimotoKisiniaPackagesV1', 'cleverKitimotoBranchesV1'));
create policy app_storage_staff_read on public.app_storage for select to authenticated
  using (public.is_staff() and storage_key <> 'cleverKitimotoStaffAccountsV1');
create policy app_storage_admin_manager_insert on public.app_storage for insert to authenticated
  with check (public.staff_role() in ('admin', 'manager'));
create policy app_storage_admin_manager_update on public.app_storage for update to authenticated
  using (public.staff_role() in ('admin', 'manager'))
  with check (public.staff_role() in ('admin', 'manager'));
create policy app_storage_admin_manager_delete on public.app_storage for delete to authenticated
  using (public.staff_role() in ('admin', 'manager'));
create policy app_storage_seller_branch_insert on public.app_storage for insert to authenticated
  with check (public.staff_role() = 'seller' and storage_key like '%' || (auth.jwt() -> 'app_metadata' ->> 'branch_id'));
create policy app_storage_seller_branch_update on public.app_storage for update to authenticated
  using (public.staff_role() = 'seller' and storage_key like '%' || (auth.jwt() -> 'app_metadata' ->> 'branch_id'))
  with check (public.staff_role() = 'seller' and storage_key like '%' || (auth.jwt() -> 'app_metadata' ->> 'branch_id'));

revoke all on public.orders, public.sales, public.app_storage from anon, authenticated;
grant insert on public.orders to anon, authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.sales to authenticated;
grant select on public.app_storage to anon;
grant select, insert, update, delete on public.app_storage to authenticated;

commit;
