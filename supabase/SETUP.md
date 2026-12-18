# Supabase — Clever Kitimoto (connected)

Project URL: `https://vvtipknififdybbmrduo.supabase.co`

Config is in `assets/js/cloud-config.js` (enabled).

## Create tables and seed the initial app data

1. Open [SQL Editor for this project](https://supabase.com/dashboard/project/vvtipknififdybbmrduo/sql/new)
2. Copy all of `schema.sql` into a new query and click **Run**.
3. The script creates or updates `orders`, `sales`, and `app_storage`, enables Realtime, and seeds the default main branch, starting POS products, and menu prices. It is safe to run again and will not replace existing cloud records.
4. Run `secure-auth-migration.sql` to remove the compatibility policies that expose staff data.
5. Run `kisinia-packages-migration.sql` to save the kisinia, ugali, ndizi, and sides package catalog in Supabase for customer menu sync.
6. Open Admin → **Zana** → **Jaribu Muunganisho** to verify the app connection.
7. Run `order-status-tracking.sql` to let customers look up the latest order status using their order reference and phone number. This function returns only the status fields and does not expose the orders table to anonymous readers.

## Secure staff sign-in

Staff sign in to `admin.html` with their Supabase Auth email and password. The admin login accepts `admin` or `clever` as aliases for `clever@gmail.com`; other staff should use their email until their usernames are explicitly mapped in the login code. There are no built-in shared passwords. Create staff users in Supabase Authentication, then assign their role in `auth.users.raw_app_meta_data` using trusted Supabase Dashboard SQL or server tooling. Use `role: admin`, `manager`, or `seller`; sellers also need a `branch_id` matching a branch ID. Never set these claims from browser code or `user_metadata`.

The migration keeps public menu and branch reads and customer order submission available. Reading orders, sales, stock, and staff records requires a signed-in staff account; seller database access is limited to the branch claim. Do not retain any old permissive `*_public_*` policies after running the migration. The publishable key remains visible in browser code by design; keep service-role and payment secrets server-side.

### Register staff from Admin

Deploy the `admin-create-staff` Edge Function once so Admin → Wafanyakazi can create actual Supabase Auth accounts:

```sh
npx supabase functions deploy admin-create-staff
```

The function uses Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY`, verifies the caller is an authenticated admin, creates a confirmed account, and sets the role (plus `branch_id` for sellers) in protected app metadata. Do not put a service-role key in browser code. Registration requires the employee's work email, username alias, role, branch for sellers, and a password of at least 8 characters. The password is sent only to Supabase Auth and is not saved in the staff list.

## Snippe online payment

Customer checkout offers Snippe mobile-money checkout. The order total is the menu total; there is no service fee, and delivery is paid separately. The order is saved first, Snippe collects the exact order total on its hosted checkout page, and the signed webhook changes the order payment state to **Imelipwa** only after confirmation.

1. **Rotate the Snippe API key that was pasted into chat.** Treat that key as exposed. Create a replacement with the `collection:create` scope; do not paste it into this repository or the browser.
2. In the Snippe dashboard, copy the account's webhook signing secret. Keep both values private.
3. Run `snippe-payment-migration.sql` in Supabase SQL Editor so the new payment columns exist. A fresh Supabase project can instead run the full `schema.sql`.
4. In the project terminal, sign the Supabase CLI in to your account. This uses a Supabase access token from your Supabase account settings; enter it only into the terminal prompt:

   ```sh
   npx --yes supabase@latest login
   ```

5. Run the deployment helper:

   ```sh
   bash scripts/deploy-snippe.sh
   ```

   It asks for your live HTTPS site URL and the **rotated** Snippe API key and webhook signing secret. Secret inputs are hidden; the helper writes them to a temporary permission-restricted file, sends them to project `vvtipknififdybbmrduo`, then deletes that file. It deploys the function with JWT verification disabled so Snippe can deliver webhooks. The function uses Supabase's server-side service-role key; no Snippe key is included in browser code.

After deployment, choose **Lipa online** in the menu. The customer is redirected to Snippe's hosted checkout; the order remains visible in Admin while payment is pending. A return to the menu shows the confirmed status after Snippe's signed webhook updates the order.

Local browser data that is not already in Supabase is uploaded when the app next connects. The SQL file cannot include data stored only in a browser's local storage.

## Security note

Browser code can always be inspected; this setup protects data and staff actions with Supabase Auth and row-level security rather than trying to hide front-end source. Existing users should change any passwords previously shared in the older built-in login.
