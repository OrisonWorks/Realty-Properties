// Tutorial scripts: system administrator (A).
const dialog = (p) => p.getByRole("dialog");

export default [
  {
    code: "A01",
    slug: "admin-settings-overview",
    role: "admin",
    title: "Settings for system administrators",
    summary: "Company details and the ten settings sections",
    start: "/manager/settings",
    async run(t) {
      const p = t.page;
      await t.note("Settings appears in the side menu for system administrators only.");
      await t.say("The sections down the left cover users, compliance, automation, integrations, data and the audit log.");
      await t.point(p.getByRole("link", { name: "General Settings" }).locator("xpath=.."), { hold: 2400 });
      await t.unring();
      await t.say("General Settings holds the company details shown to tenants and printed on documents.");
      await t.point(p.getByLabel("Company name"), { hold: 1000 });
      await t.point(p.getByLabel("Company email"), { hold: 1200 });
      await t.unring();
      await t.say("Roles & Permissions shows what each role can do.");
      await t.click(p.getByRole("link", { name: "Roles & Permissions" }), { after: 2200 });
      await t.say("Templates & Payment Details holds the bank details printed on invoices.");
      await t.click(p.getByRole("link", { name: "Templates & Payment Details" }), { after: 1600 });
      await t.point(p.getByLabel(/Bank details/), { hold: 1600 });
      await t.unring();
      await t.say("System Integrations shows whether payments, email and daily automation are live.");
      await t.click(p.getByRole("link", { name: "System Integrations" }), { after: 2400 });
      await t.note("Sandbox payments and unconfigured email are switched on by the technical team before go-live.");
    },
    endTitle: "Next: users and passwords",
    endText: "Video A02 covers staff users and password resets.",
  },
  {
    code: "A02",
    slug: "admin-users-and-password-resets",
    role: "admin",
    title: "Managing users and resetting passwords",
    summary: "Add staff, change roles and reset passwords",
    start: "/manager/settings?section=users",
    async run(t) {
      const p = t.page;
      await t.say("User Management lists staff and tenant logins with their role, status and last sign-in.");
      await t.say("To add a staff member, select Add Staff User.");
      await t.click(p.getByRole("button", { name: "+ Add Staff User" }), { after: 900 });
      const d = dialog(p);
      await t.type(d.getByLabel("Full name *"), "Mary Phiri");
      await t.type(d.getByLabel("Email *"), "mary.phiri@realtyprojectsales.co.zm");
      await t.select(d.getByLabel("Role *"), { label: "Property Manager" });
      await t.say("Leave the password blank to generate a temporary one.");
      await t.click(d.getByRole("button", { name: "Create User" }), { after: 1800 });
      await t.say("The banner shows the temporary password. It is also emailed when email is switched on.");
      await t.point(p.getByText(/Temporary password/).first(), { hold: 2000 });
      await t.unring();
      await t.say("Edit changes a user's name, role or status. Disable leavers instead of deleting them.");
      const row = p.locator("tr").filter({ hasText: "mary.phiri@" });
      await t.point(row.getByRole("button", { name: "Edit" }), { hold: 1400 });
      await t.unring();
      await t.say("Reset password gives any user, tenants included, a new temporary password.");
      await t.click(row.getByRole("button", { name: "Reset password" }), { after: 1800 });
      await t.point(p.getByText(/New temporary password/).first(), { hold: 2000 });
      await t.unring();
      await t.note("Confirm who you are speaking to before handing over a password.");
    },
    endTitle: "Next: automation and data",
    endText: "Video A03 covers automation, exports and the audit log.",
  },
  {
    code: "A03",
    slug: "admin-automation-data-and-audit",
    role: "admin",
    title: "Automation, data exports and the audit log",
    summary: "Reminders, invoicing rules, backups and activity history",
    start: "/manager/settings?section=automation",
    async run(t) {
      const p = t.page;
      await t.say("Notifications & Alerts switches each automatic rule on or off.");
      await t.point(p.getByText("Auto-generate monthly rent invoices"), { hold: 1200 });
      await t.point(p.getByText(/Send payment reminders/), { hold: 1200 });
      await t.unring();
      await t.say("Set the rent due day and how many days ahead reminders and compliance alerts go out.");
      await t.type(p.getByLabel("Reminder days before due"), "5");
      await t.click(p.getByRole("button", { name: "Save" }).first(), { after: 1800 });
      await t.say("Automation runs every day. Run Automation Now runs it immediately without duplicates.");
      await t.point(p.getByRole("button", { name: /Run/ }).first(), { hold: 1500 });
      await t.unring();
      await t.say("Data & Backups downloads a full export and registers as spreadsheets.");
      await t.click(p.getByRole("link", { name: "Data & Backups" }), { after: 1600 });
      await t.point(p.getByRole("link", { name: /Download Data Export/ }), { hold: 1500 });
      await t.unring();
      await t.say("The Audit & Activity Log records who did what and when.");
      await t.click(p.getByRole("link", { name: "Audit & Activity Log" }), { after: 2400 });
      await t.scrollBy(300);
      await t.note("Use it to check sign-ins, payments, invoice changes and password resets.");
    },
    endTitle: "Administrator videos complete",
    endText: "See the training guide for exercises and the trainer checklist.",
  },
];
