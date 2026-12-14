# Realty Project Sales – Property Management System

A web portal for managing multiple properties, built from *Property Management System – Business Specifications* (D. Daka, 11/12/2026).

There is **one login page**. After sign-in, the system sends each user to the area for their role:

| Role | Area | Can do |
|---|---|---|
| **Tenant** | `/tenant` | Dashboard, My Details (change requests that need approval), Account Details (invoices, receipts, payment history, statement, PDF downloads), Make Payment (Visa, bank transfer, MTN/Airtel mobile money), Notices & Queries |
| **Property Manager** | `/manager` | Dashboard, Properties (per property: overview, units, tenant list, tenant profiles, finances & compliance, notices & queries), Accounts, Notices & Queries, Reports & Compliance, Approvals |
| **System Administrator** | `/manager` + Settings | Everything a manager can do, plus Settings: company info, users & roles, compliance types, automation, payment details, integrations, backups, audit log |

## Quick start

The app needs a PostgreSQL database. The hosted version uses Neon through Vercel.

```bash
npm install
npx vercel link        # once: connect this folder to the Vercel project
npx vercel env pull .env.local   # brings down DATABASE_URL, BLOB_READ_WRITE_TOKEN, …
npm run setup          # create tables + load demo data  (⚠ wipes the database it points at)
npm run dev            # http://localhost:3000
```

Plain `npm run db:seed` gives every demo login the password **`Password123!`**:

| Role | Email |
|---|---|
| System Administrator | `admin@realtyprojectsales.co.zm` |
| Property Manager | `manager@realtyprojectsales.co.zm` |
| Tenant (ABC Electronics) | `abc@abcretail.co.zm` |

For a public deployment, seed with `SEED_SECURE=1` instead. The three logins then get random strong passwords, printed once, and every other demo account is locked. The live Vercel site was seeded this way.

`npm run db:seed` wipes the database and reloads the demo data at any time.

## Light and dark mode

The sun/moon button in the top bar (and on the login page) switches themes. The choice is saved in a `theme` cookie, so the server renders the right theme and there is no flash on load. On a first visit the theme follows the device's setting. Theme colours are CSS variables in `src/app/globals.css`, with a dark override under `.dark`. Chart colours are validated separately for each mode.

## Tech stack

- **Next.js 15** (App Router, server components, server actions) with TypeScript and Tailwind CSS 4
- **Prisma 6** + **PostgreSQL** (Neon). Uploads go to private **Vercel Blob** storage when `BLOB_READ_WRITE_TOKEN` is set, or to `storage/uploads/` locally.
- **Auth**: bcrypt password hashes and a signed, httpOnly JWT session cookie (`jose`). Roles are enforced in middleware and again in every page, action and API route.
- **PDFs** (invoices, receipts, statements, reports) are generated on the server with `pdfkit`. Charts use `recharts`. Emails are sent with `nodemailer`.

## How the money works

- **Balance** = invoices − completed payments. A positive balance means money is owed; a negative balance is a credit (paid ahead).
- **Arrears** are only the unpaid amounts on invoices *past their due date*. Arrears show in red and credit in blue, as the spec asks. A bill that is issued but not yet due shows neutrally as "Amount Due".
- Payments are applied to the **oldest invoices first**. Every invoice records its status (Unpaid, Part Paid, Paid) and when it was fully paid. On-time collection rates and the average collection period are calculated from those records.
- **Payments made outside the portal** (cash, cheque, direct deposit) are recorded on the tenant's profile. This issues a receipt immediately. Payments can be reversed and invoices voided; allocations are recalculated automatically.
- **Bank transfers** made through the portal stay *Pending* until a manager confirms that the money has arrived (*Accounts → Bank Transfers Awaiting Confirmation*).

## Automation (daily)

`GET /api/cron` with the header `Authorization: Bearer $CRON_SECRET` runs the daily tasks. An admin can also run them from *Settings → Notifications & Alerts*. Running them more than once never creates duplicates. Each task can be switched on or off in Settings:

- creates the monthly invoice for every active lease (due on the configured day of the month)
- sends rent reminders N days before the due date
- sends overdue notices to tenants, plus a summary to managers
- sends compliance expiry alerts, and marks expired items *Not Compliant*
- marks leases *Expired* when their end date has passed

Schedule it once a day, for example with Windows Task Scheduler, cron, or your host's scheduler.

## Payments: going live

The app ships with a **sandbox gateway**, so the whole flow works for demos with no real money involved. In a production build the sandbox is switched off: tenants see only bank transfer, and the Visa and mobile money options are hidden. Set `ALLOW_SANDBOX_PAYMENTS=true` to show them on a training or demo copy, never on the live site. To take real card and mobile money payments:

1. Pick a Zambian gateway that supports Visa and MTN/Airtel mobile money (for example DPO Pay, Flutterwave or Lenco).
2. Implement the `PaymentProvider` interface in `src/lib/payments.ts`. You need `initiate()` (which returns the gateway checkout URL) and `verifyWebhook()`. Register the provider in `PROVIDERS`.
3. Set `PAYMENT_PROVIDER` and the gateway keys in `.env`, and point the gateway's webhook at `POST /api/payments/webhook`.

## Email

Set the `SMTP_*` variables in `.env`. Until they are set, emails (login details, invoices, receipts, reminders, notices) are printed to the server console instead of being sent.

## Testing

Start the app with `npm run build && npx next start -p 3100`, then run:

```bash
npm run test:smoke   # every page, PDF and report for each role, plus access-control checks
npm run test:e2e     # real form submissions: login, payments, queries, approvals, uploads, tenants, settings
npm run db:seed      # reset the demo data afterwards (e2e changes the data)
```

## Deployment checklist

- [ ] Set a random `SESSION_SECRET` of 32+ characters, and set `CRON_SECRET` and `APP_URL`.
- [ ] Switch to PostgreSQL (or keep SQLite on a persistent disk) and run `npm run db:migrate`.
- [ ] Do **not** run the demo seed in production. Instead, create the first admin with a one-off script, or seed it and then change its password.
- [ ] Configure SMTP and a real payment gateway.
- [ ] Back up the database and the `storage/uploads/` folder (lease documents, certificates, attachments).
- [ ] Serve over HTTPS. The session cookie is `secure` in production.

## Project layout

```
prisma/schema.prisma        data model (properties, units, tenants, leases, invoices, payments, notices, queries, compliance…)
prisma/seed.ts              demo data
src/middleware.ts           role-based route protection
src/lib/billing.ts          balances, payment allocation, invoicing, statements, collection stats, automation
src/lib/payments.ts         payment-gateway interface + sandbox provider
src/lib/pdf.ts              invoice / receipt / statement / report PDFs
src/lib/actions/*.ts        server actions (auth, tenant, manager, admin)
src/app/tenant/**           tenant portal
src/app/manager/**          property manager / admin portal
src/app/api/**              document downloads, reports, file serving, cron, webhook, backup
scripts/                    smoke + end-to-end tests
```
