// Tutorial scripts: getting started (C) and tenant portal (T).
import { readFileSync } from "node:fs";

const TENANT = "abc@abcretail.co.zm";
const PASSWORD = "Password123!";

/** The reset link the server printed instead of emailing it (email is off in the training copy). */
function latestResetLink() {
  const log = process.env.TRAINING_SERVER_LOG;
  if (!log) throw new Error("TRAINING_SERVER_LOG is not set");
  const all = [...readFileSync(log, "utf8").matchAll(/\/reset-password\?token=([A-Za-z0-9_-]+)/g)];
  if (!all.length) throw new Error("no reset link in the server log");
  return `/reset-password?token=${all.at(-1)[1]}`;
}

export default [
  {
    code: "C01",
    slug: "signing-in-and-finding-your-way",
    role: null,
    title: "Signing in and finding your way around",
    summary: "One sign-in page for tenants, managers and administrators",
    start: "/login",
    async run(t) {
      const p = t.page;
      await t.note("Everyone signs in on this one page: tenants, property managers and administrators.");
      await t.say("Enter the email address you were registered with.");
      await t.type(p.getByPlaceholder("Username or Email Address"), TENANT);
      await t.say("Enter your password. Select the eye icon to check what you typed.");
      await t.type(p.getByPlaceholder("Password"), PASSWORD, { delay: 80 });
      await t.click(p.getByRole("button", { name: "Toggle password visibility" }));
      await t.click(p.getByRole("button", { name: "Toggle password visibility" }), { after: 500 });
      await t.say("You don't have to pick Tenant or Manager: these buttons only explain where you will land.");
      await t.click(p.getByRole("button", { name: /Tenant Login/ }), { after: 1800 });
      await t.say("Select Login.");
      await t.click(p.getByRole("button", { name: /^Login/ }), { after: 300 });
      await t.waitUrl(/\/tenant$/);
      await t.say("The portal recognised a tenant account and opened the tenant dashboard.");
      await t.say("The side menu lists the pages for your role. The menu button hides or shows it.");
      await t.point(p.getByRole("button", { name: "Toggle menu" }), { hold: 1400 });
      await t.unring();
      await t.say("The moon icon switches to dark mode. Your device remembers the choice.");
      await t.click(p.getByRole("button", { name: "Toggle dark mode" }), { after: 2200 });
      await t.click(p.getByRole("button", { name: "Toggle dark mode" }), { after: 900 });
      await t.say("The bell opens your notifications. The red number counts unread ones.");
      await t.point(p.getByRole("link", { name: "Notifications" }).first(), { hold: 1600 });
      await t.unring();
      await t.say("Your name opens a menu with Notifications, My Details and Log Out.");
      await t.click(p.locator("header button").filter({ hasText: "Tenant" }), { after: 1600 });
      await t.say("Always log out when you finish, especially on a shared computer.");
      await t.click(p.getByRole("button", { name: "Log Out" }).first(), { after: 300 });
      await t.waitUrl(/\/login/);
      await t.note("You are back on the sign-in page, and the green banner confirms you logged out.");
    },
    endTitle: "Next: forgotten passwords",
    endText: "Video C02 shows how to reset a password yourself.",
  },
  {
    code: "C02",
    slug: "resetting-a-forgotten-password",
    role: null,
    title: "Resetting a forgotten password",
    summary: "Get a reset link by email and choose a new password",
    start: "/login",
    async run(t) {
      const p = t.page;
      await t.say("On the sign-in page, select Forgot password?");
      await t.click(p.getByRole("link", { name: "Forgot password?" }), { after: 300 });
      await t.waitUrl(/forgot-password/);
      await t.say("Enter the email address you sign in with, then select Send Reset Link.");
      await t.type(p.getByPlaceholder("Email address you sign in with"), TENANT);
      await t.click(p.getByRole("button", { name: /Send Reset Link/ }), { after: 300 });
      await t.waitUrl(/sent=1/);
      await t.say("For your security the page never says whether the address has an account.");
      await t.say("Check your inbox. The link works once and expires after one hour.");
      await t.note("Opening the link from the email…", { ms: 1800 });
      await t.goto(latestResetLink());
      await t.say("The page shows which account you are resetting.");
      await t.point(p.locator("h1 + p"), { hold: 1200 });
      await t.unring();
      await t.say("Type a new password of at least 8 characters, twice.");
      await t.type(p.getByPlaceholder("New password (at least 8 characters)"), PASSWORD, { delay: 70 });
      await t.type(p.getByPlaceholder("Confirm new password"), PASSWORD, { delay: 70 });
      await t.click(p.getByRole("button", { name: /Set New Password/ }), { after: 300 });
      await t.waitUrl(/\/login/);
      await t.say("Done. Sign in with your new password. The old link can no longer be used.");
      await t.note("No email after a few minutes? Check spam, then call the office for a reset.");
    },
    endTitle: "Next: your role's videos",
    endText: "Tenants continue with T01. Staff continue with M01.",
  },
  {
    code: "T01",
    slug: "tenant-dashboard",
    role: "tenant",
    title: "Your tenant dashboard",
    summary: "Shops, balance, payments and notices at a glance",
    start: "/tenant",
    async run(t) {
      const p = t.page;
      await t.note("After signing in, tenants land on this dashboard.");
      const tile = (name) => p.locator("div.rounded-xl").filter({ has: p.getByRole("heading", { name, exact: true }) });
      await t.say("Details lists the shops you rent, their size and the property.");
      await t.point(tile("Details"), { hold: 1800 });
      await t.say("Account Details shows your balance, any overdue amount and the next due date.");
      await t.point(tile("Account Details"), { hold: 2000 });
      await t.say("Payment Prompts takes you to Make Payment: Visa, bank transfer or mobile money.");
      await t.point(tile("Payment Prompts"), { hold: 1800 });
      await t.say("Notices and Queries shows the latest notices and your open queries.");
      await t.point(tile("Notices and Queries"), { hold: 2000 });
      await t.unring();
      await t.say("Each tile's button opens the full page. Let's open Account Details.");
      await t.click(p.getByRole("link", { name: /View Account/ }), { after: 300 });
      await t.waitUrl(/tenant\/account/);
      await t.note("The same pages are always available from the side menu.");
    },
    endTitle: "Next: My Details",
    endText: "Video T02 shows how to keep your details up to date.",
  },
  {
    code: "T02",
    slug: "tenant-my-details",
    role: "tenant",
    title: "Keeping your details up to date",
    summary: "Contact details, password, business changes and sales figures",
    start: "/tenant/details",
    async run(t) {
      const p = t.page;
      await t.note("My Details holds your login, contact and business information.");
      await t.say("Change Password asks for your current password, then the new one twice.");
      await t.click(p.getByRole("button", { name: "Change Password" }), { after: 1600 });
      await t.click(p.getByRole("button", { name: "Cancel" }).first(), { after: 600 });
      await t.say("Contact details change straight away. Update a number, then save.");
      await t.type(p.getByLabel("Alternative Contact"), "+260 977 123 456");
      await t.click(p.getByRole("button", { name: "Save Contact Details" }), { after: 1400 });
      await t.say("The green banner confirms the change was saved.");
      await t.say("Business name, business type and your sign-in email need the property manager's approval.");
      await t.scroll(p.getByRole("heading", { name: "Business Information" }));
      await t.click(p.getByRole("button", { name: "Request Change" }), { after: 900 });
      await t.select(p.getByLabel("Field"), "businessType");
      await t.type(p.getByLabel("New value"), "Consumer Electronics & Appliances");
      await t.type(p.getByLabel("Reason (optional)"), "Wider product range");
      await t.click(p.getByRole("button", { name: "Submit for Approval" }), { after: 1600 });
      await t.scroll(p.getByRole("heading", { name: "Business Information" }));
      await t.say("Your request is listed as Pending. You get a notification when it is decided.");
      await t.point(p.locator("table").filter({ hasText: "New value" }), { hold: 1800 });
      await t.unring();
      await t.say("Optionally, share monthly sales to support turnover reviews.");
      await t.scroll(p.getByRole("heading", { name: /Business Sales/ }));
      await t.type(p.getByLabel("Sales (ZMW)"), "185000");
      await t.click(p.locator("form").filter({ has: p.getByLabel("Sales (ZMW)") }).getByRole("button", { name: "Save" }), { after: 1600 });
      await t.scroll(p.getByRole("heading", { name: /Business Sales/ }));
      await t.note("Only property management staff can see your sales figures.");
    },
    endTitle: "Next: Account Details",
    endText: "Video T03 shows your invoices, receipts and statement.",
  },
  {
    code: "T03",
    slug: "tenant-account-details",
    role: "tenant",
    title: "Invoices, receipts and your statement",
    summary: "Check your balance and download your documents",
    start: "/tenant/account",
    async run(t) {
      const p = t.page;
      await t.say("The top of the page shows your shops, your balance and the next payment due.");
      await t.point(p.locator(".card").nth(1), { hold: 2000 });
      await t.unring();
      await t.say("Invoices lists every invoice with amount, amount paid, due date and status.");
      await t.scroll(p.locator("table.tbl"));
      await t.say("Download saves any invoice as a PDF.");
      await t.point(p.getByRole("link", { name: /Download/ }).first(), { hold: 1600 });
      await t.unring();
      await t.say("Receipts lists your completed payments, each with a downloadable receipt.");
      await t.click(p.getByRole("link", { name: /^Receipts$/ }), { after: 1600 });
      await t.say("Payment History shows every payment, including bank transfers waiting for confirmation.");
      await t.click(p.getByRole("link", { name: /Payment History/ }), { after: 1600 });
      await t.say("Statement of Account shows each charge and payment with a running balance.");
      await t.click(p.getByRole("link", { name: /Statement of Account/ }), { after: 1600 });
      await t.say("The period buttons choose how far back to look: 3, 6, 12 or 24 months.");
      await t.click(p.getByRole("link", { name: "6m", exact: true }), { after: 1600 });
      await t.say("Download the statement for that period as a PDF from the bar below.");
      await t.scroll(p.getByRole("link", { name: /Month Statement/ }));
      await t.point(p.getByRole("link", { name: /Month Statement/ }), { hold: 1800 });
      await t.unring();
    },
    endTitle: "Next: making a payment",
    endText: "Videos T04 and T05 show how to pay.",
  },
  {
    code: "T04",
    slug: "tenant-pay-by-mobile-money-or-card",
    role: "tenant",
    title: "Paying by mobile money or card",
    summary: "Pay online and get your receipt straight away",
    start: "/tenant/pay",
    async run(t) {
      const p = t.page;
      await t.say("First choose how much to pay: the full balance, this month only, or another amount.");
      await t.click(p.getByText(/Current Period Only/), { after: 1000 });
      await t.say("The reference describes the payment. It defaults to this month's rent.");
      await t.point(p.getByLabel(/Payment Reference/), { hold: 1500 });
      await t.unring();
      await t.say("Then choose a method. Here we pay by mobile money.");
      await t.click(p.getByRole("button", { name: /Mobile Money/ }), { after: 900 });
      await t.say("Check the phone number that will receive the payment prompt.");
      await t.point(p.getByLabel(/Mobile money number/), { hold: 1500 });
      await t.unring();
      await t.say("The bar at the bottom confirms the amount. Select Proceed to Pay.");
      await t.click(p.getByRole("button", { name: /Proceed to Pay/ }), { after: 300 });
      await t.waitUrl(/pay\/checkout/);
      await t.say("Approve the prompt on your phone with your PIN.");
      await t.note("This training copy uses a test gateway marked SANDBOX: no money moves.");
      await t.click(p.getByRole("button", { name: "Approve" }), { after: 300 });
      await t.waitUrl(/pay\/done/);
      await t.say("Payment Successful shows the receipt number and your new balance.");
      await t.point(p.locator("dl"), { hold: 1800 });
      await t.unring();
      await t.say("Download Receipt saves the receipt. It is also kept under Account Details.");
      await t.point(p.getByRole("link", { name: /Download Receipt/ }), { hold: 1600 });
      await t.unring();
      await t.note("Paying by Visa works the same way, on a secure card page.");
    },
    endTitle: "Next: paying by bank transfer",
    endText: "Video T05 shows how to pay with a bank transfer.",
  },
  {
    code: "T05",
    slug: "tenant-pay-by-bank-transfer",
    role: "tenant",
    title: "Paying by bank transfer",
    summary: "Get the bank details and the reference to quote",
    start: "/tenant/pay",
    async run(t) {
      const p = t.page;
      await t.say("Choose the amount. Here we enter another amount.");
      await t.type(p.getByPlaceholder("ZMW 0.00"), "10000");
      await t.say("Choose Bank Transfer, then Proceed to Pay.");
      await t.click(p.getByRole("button", { name: /Bank Transfer/ }), { after: 900 });
      await t.click(p.getByRole("button", { name: /Proceed to Pay/ }), { after: 300 });
      await t.waitUrl(/pay\/bank/);
      await t.say("The page shows the amount and the company's bank details.");
      await t.point(p.locator("dl"), { hold: 1800 });
      await t.unring();
      await t.say("Quote this payment reference exactly, so the payment can be matched to your account.");
      await t.point(p.locator("dd.font-mono"), { hold: 2200 });
      await t.unring();
      await t.say("After transferring, add your bank's transaction reference if you have it.");
      await t.type(p.getByLabel(/bank transaction reference/), "FNB 448812");
      await t.click(p.getByRole("button", { name: "I have made the transfer" }), { after: 300 });
      await t.waitUrl(/tab=payments/);
      await t.say("The payment shows as Pending until the property manager confirms the money arrived.");
      await t.scroll(p.locator("table.tbl"));
      await t.note("Once confirmed, your receipt is issued automatically and you are notified.");
    },
    endTitle: "Next: notices and queries",
    endText: "Video T06 shows how to read notices and raise a query.",
  },
  {
    code: "T06",
    slug: "tenant-notices-and-queries",
    role: "tenant",
    title: "Reading notices and lodging queries",
    summary: "Stay informed and raise issues with property management",
    start: "/tenant/notices",
    async run(t) {
      const p = t.page;
      await t.say("Notices from property management are listed newest first, with type and property.");
      await t.point(p.locator(".card").first(), { hold: 2000 });
      await t.unring();
      await t.say("To raise an issue, use Lodge a Query. Choose the query type first.");
      await t.select(p.getByLabel(/Query Type/), "Maintenance");
      await t.type(p.getByLabel("Subject").first(), "Air conditioner not cooling");
      await t.type(p.getByLabel(/Your Message/), "The air conditioner in Shop A1 has stopped cooling since Monday. Please send a technician.", { delay: 30 });
      await t.click(p.getByRole("button", { name: /Submit Query/ }), { after: 1600 });
      await t.say("Your query gets a reference number and appears under My Queries.");
      await t.scroll(p.getByRole("heading", { name: "My Queries" }));
      await t.say("Select View to follow the conversation and reply.");
      await t.click(p.getByRole("link", { name: /^View/ }).first(), { after: 300 });
      await t.waitUrl(/tenant\/queries\//);
      await t.type(p.getByPlaceholder(/Add a reply|re-open/), "The technician can access the shop from 8 am.", { delay: 35 });
      await t.click(p.getByRole("button", { name: "Send Reply" }), { after: 1600 });
      await t.say("Replies from property management appear here, and you get a notification.");
      await t.goto("/tenant/notices");
      await t.say("For emergencies, call the numbers at the bottom of the page.");
      await t.scroll(p.getByText("Contact Us for Urgent Matters"));
      await t.point(p.getByText("Contact Us for Urgent Matters"), { hold: 1600 });
      await t.unring();
    },
    endTitle: "Tenant videos complete",
    endText: "You can now use every part of the tenant portal.",
  },
];
