// Tutorial scripts: property manager (M). Run in order: later videos use what earlier ones create.

const tenantPage = async (db, businessName) => `/manager/tenants/${(await db.tenant.findFirstOrThrow({ where: { businessName } })).id}`;
const propertyPage = async (db, name, sub = "") => `/manager/properties/${(await db.property.findFirstOrThrow({ where: { name } })).id}${sub}`;
const dialog = (p) => p.getByRole("dialog");
const isoDate = (d) => d.toISOString().slice(0, 10);

export default [
  {
    code: "M01",
    slug: "manager-dashboard",
    role: "manager",
    title: "The property manager dashboard",
    summary: "Your portfolio, queries and collections at a glance",
    start: "/manager",
    async run(t) {
      const p = t.page;
      await t.note("Property managers land on this dashboard after signing in.");
      await t.say("The tiles count properties, shops, active tenants and open queries.");
      await t.point(p.getByText("Properties Managed").locator("xpath=ancestor::div[contains(@class,'card') or contains(@class,'rounded')][1]"), { hold: 1500 });
      await t.point(p.getByText("Open Queries").first().locator("xpath=ancestor::div[contains(@class,'card') or contains(@class,'rounded')][1]"), { hold: 1300 });
      await t.unring();
      await t.say("Below are your managed properties and the newest open queries.");
      await t.scroll(p.getByText("Managed Properties").first());
      await t.say("The collection summary shows billed, collected, outstanding and the collection rate.");
      await t.scroll(p.getByText("Collection rate").first());
      await t.point(p.getByText("Collection rate").first(), { hold: 1500 });
      await t.unring();
      await t.say("The side menu leads to every area. Red numbers flag work waiting for you.");
      await t.top();
      await t.point(p.locator("aside nav ul"), { hold: 2200 });
      await t.unring();
      await t.note("Accounts: transfers to confirm. Notices and Queries: open queries. Approvals: tenant requests.");
    },
    endTitle: "Next: properties",
    endText: "Video M02 shows how to find and add properties.",
  },
  {
    code: "M02",
    slug: "manager-properties",
    role: "manager",
    title: "Finding and adding properties",
    summary: "Search the portfolio and register a new property",
    start: "/manager/properties",
    async run(t) {
      const p = t.page;
      await t.say("Properties totals the portfolio and shows each property as a card.");
      await t.scrollBy(320);
      await t.top();
      await t.say("Search by name or location, then select Filter.");
      await t.type(p.getByPlaceholder(/Search properties/), "Lusaka");
      await t.click(p.getByRole("button", { name: "Filter" }), { after: 1600 });
      await t.say("To register a new property, select Add Property.");
      await t.click(p.getByRole("button", { name: "Add Property" }), { after: 900 });
      await t.type(p.getByLabel("Property name *"), "Kabulonga Corner");
      await t.type(p.getByLabel("Location (town/city) *"), "Lusaka");
      await t.select(p.getByLabel("Property type"), "Shopping Centre");
      await t.type(p.getByLabel("Address"), "Plot 12, Kabulonga Road");
      await t.type(p.getByLabel("About the property"), "Neighbourhood centre with 12 shops and secure parking.", { delay: 30 });
      await t.say("Add a photo if you have one, then select Create Property.");
      await t.click(p.getByRole("button", { name: "Create Property" }), { after: 300 });
      await t.waitUrl(/\/manager\/properties\/[^/?]+/);
      await t.say("The new property's page opens, ready for its shops.");
    },
    endTitle: "Next: a property's page",
    endText: "Video M03 covers shops, units and property details.",
  },
  {
    code: "M03",
    slug: "manager-property-shops-and-units",
    role: "manager",
    title: "A property's page: shops and units",
    summary: "Edit property details and manage its shops",
    start: (db) => propertyPage(db, "Riverside Mall"),
    async run(t) {
      const p = t.page;
      await t.say("The top shows location, number of shops, active tenants and lettable area.");
      await t.say("Edit Property changes the name, type, status, address, description and photo.");
      await t.click(p.getByRole("button", { name: "Edit Property" }), { after: 1800 });
      await t.click(dialog(p).getByRole("button", { name: "Close" }), { after: 600 });
      await t.say("Three tiles lead to this property's tenants, finances and compliance, and queries.");
      await t.scroll(p.getByText("Tenant Details").first());
      await t.say("Shops / Units lists every shop with area, rent, service charge and occupancy.");
      await t.scroll(p.getByRole("button", { name: /Add Unit/ }));
      await t.say("To add a shop, fill in the last row and select Add Unit.");
      await t.type(p.getByLabel("Shop no./letter *"), "G12");
      await t.type(p.getByLabel("Area (m²) *"), "40");
      await t.type(p.getByLabel("Monthly rent (ZMW) *"), "34000");
      await t.type(p.getByLabel("Service charge (ZMW)"), "2500");
      await t.click(p.getByRole("button", { name: /Add Unit/ }), { after: 1600 });
      await t.say("The shop is added as Vacant, ready to be let.");
      await t.scroll(p.getByText("G12").first());
      await t.point(p.locator("tr").filter({ hasText: "G12" }).first(), { hold: 1800 });
      await t.unring();
    },
    endTitle: "Next: adding a tenant",
    endText: "Video M04 onboards a tenant with a lease.",
  },
  {
    code: "M04",
    slug: "manager-adding-a-tenant-and-lease",
    role: "manager",
    title: "Adding a tenant and their lease",
    summary: "Onboard a business and give them portal access",
    start: (db) => propertyPage(db, "Riverside Mall", "/tenants"),
    async run(t) {
      const p = t.page;
      await t.say("Tenant Details counts tenants up to date, in arrears and with open queries.");
      await t.say("Select Add Tenant.");
      await t.click(p.getByRole("button", { name: /Add Tenant/ }), { after: 900 });
      const d = dialog(p);
      await t.say("Business name and sign-in email are required. The email becomes their login.");
      await t.type(d.getByLabel("Business name *"), "Kafue Coffee House");
      await t.type(d.getByLabel("Business type"), "Café");
      await t.type(d.getByLabel("Contact person"), "Grace Mwale");
      await t.type(d.getByLabel("Email (login) *"), "grace@kafuecoffee.co.zm");
      await t.type(d.getByLabel("Primary phone"), "+260 966 555 010");
      await t.say("Leave the password blank: the portal generates a temporary one.");
      await t.point(d.getByLabel("Initial password"), { hold: 1200 });
      await t.unring();
      await t.say("Optionally add the lease now: pick a vacant shop and the lease dates.");
      const shop = d.getByLabel("Shop / unit");
      const g12 = await shop.locator("option", { hasText: "G12" }).first().getAttribute("value");
      await t.select(shop, g12);
      const start = new Date(), end = new Date();
      end.setFullYear(end.getFullYear() + 1);
      await d.getByLabel("Start date").fill(isoDate(start));
      await d.getByLabel("End date").fill(isoDate(end));
      await t.point(d.getByLabel("End date"), { hold: 900 });
      await t.unring();
      await t.say("Blank rent and service charge use the shop's list amounts. Attach the signed lease PDF if ready.");
      await t.click(d.getByRole("button", { name: "Create Tenant" }), { after: 300 });
      await t.waitUrl(/\/manager\/tenants\//);
      await t.say("The tenant's profile opens. The banner shows the temporary password.");
      await t.point(p.getByText(/Tenant created/).first(), { hold: 2400 });
      await t.unring();
      await t.note("Until email is switched on, give this password to the tenant yourself.");
    },
    endTitle: "Next: the tenant profile",
    endText: "Video M05 covers payments, invoices and leases.",
  },
  {
    code: "M05",
    slug: "manager-tenant-profile",
    role: "manager",
    title: "Working with a tenant's account",
    summary: "Payments, invoices, notices, queries and leases",
    start: (db) => tenantPage(db, "ABC Electronics"),
    async run(t) {
      const p = t.page;
      await t.say("A tenant's profile shows contact details, account status and rental details.");
      await t.say("Record Payment logs cash, cheques or deposits received outside the portal.");
      await t.click(p.getByRole("button", { name: /Record Payment/ }).first(), { after: 900 });
      const d = dialog(p);
      await t.type(d.getByLabel(/Amount \(ZMW\)/), "5000");
      await t.select(d.getByLabel(/Method/), "CASH");
      await t.type(d.getByLabel(/Reference/), "Cash – front desk");
      await t.click(d.getByRole("button", { name: /Record Payment & Issue Receipt/ }), { after: 1800 });
      await t.say("A receipt is issued and the tenant is notified.");
      await t.say("Issue Invoice adds a once-off charge such as a deposit or utilities recovery.");
      await t.click(p.getByRole("button", { name: /Issue Invoice/ }).first(), { after: 900 });
      await t.type(dialog(p).getByLabel(/Description/), "Signage permit recovery");
      await t.type(dialog(p).getByLabel(/Amount/), "750");
      await t.click(dialog(p).getByRole("button", { name: "Issue Invoice" }), { after: 1800 });
      await t.say("Send Notice messages this tenant only; Log Query records a phone or walk-in request.");
      await t.point(p.getByRole("button", { name: /Send Notice/ }).first(), { hold: 1000 });
      await t.point(p.getByRole("button", { name: /Log Query/ }).first(), { hold: 1000 });
      await t.unring();
      await t.say("Lease Agreement(s): upload the signed lease, renew it, or terminate it.");
      await t.scroll(p.getByText("Lease Agreement(s)").first());
      await t.point(p.getByRole("button", { name: "Renew/Edit" }).first(), { hold: 1300 });
      await t.point(p.getByRole("button", { name: "Terminate" }).first(), { hold: 1300 });
      await t.unring();
      await t.say("Terminating frees the shop and stops monthly invoices for that lease.");
      await t.say("The account statement and invoices follow. Void cancels an invoice raised in error.");
      await t.scroll(p.getByText("Account Statement").first());
      await t.scroll(p.getByRole("button", { name: "Void" }).first());
      await t.point(p.getByRole("button", { name: "Void" }).first(), { hold: 1300 });
      await t.unring();
      await t.say("Reverse undoes a payment, for example a bounced cheque, with a reason.");
      await t.scroll(p.getByRole("button", { name: "Reverse" }).first());
      await t.point(p.getByRole("button", { name: "Reverse" }).first(), { hold: 1300 });
      await t.unring();
      await t.note("Voids and reversals are kept in the audit log.");
    },
    endTitle: "Next: finances and compliance",
    endText: "Video M06 covers a property's finances and compliance.",
  },
  {
    code: "M06",
    slug: "manager-finances-and-compliance",
    role: "manager",
    title: "A property's finances and compliance",
    summary: "Income, expenses and statutory compliance records",
    start: (db) => propertyPage(db, "Riverside Mall", "/finance"),
    async run(t) {
      const p = t.page;
      await t.say("The top shows rentals billed, collected and pending, other income and total income.");
      await t.say("The trend chart and statistics follow the selected period.");
      await t.scroll(p.getByText("Rental Collections Trend").first());
      await t.say("Statutory Compliance tracks certificates and licences with their expiry dates.");
      await t.scroll(p.getByText("Statutory Compliance").first());
      await t.click(p.getByRole("button", { name: /Add Compliance Record/ }), { after: 900 });
      const d = dialog(p);
      await t.select(d.locator("select[name=complianceTypeId]"), { index: 1 });
      await t.select(d.locator("select[name=status]"), { index: 0 });
      const due = new Date();
      due.setMonth(due.getMonth() + 11);
      await d.getByLabel(/Due \/ expiry date/).fill(isoDate(due));
      await t.point(d.getByLabel(/Due \/ expiry date/), { hold: 900 });
      await t.say("Upload the certificate as proof, add notes, then save.");
      await t.type(d.getByLabel("Notes"), "Renewed after annual inspection");
      await t.click(d.getByRole("button", { name: /Save/ }), { after: 1800 });
      await t.say("Record Income / Expense keeps the property's own statement of accounts.");
      await t.scroll(p.getByRole("button", { name: /Record Income \/ Expense/ }));
      await t.click(p.getByRole("button", { name: /Record Income \/ Expense/ }), { after: 900 });
      const e = dialog(p);
      await t.select(e.locator("select[name=kind]"), { label: "Expense" });
      await t.type(e.locator("input[name=category]"), "Maintenance");
      await t.type(e.getByLabel("Description"), "Escalator service");
      await t.type(e.getByLabel(/Amount \(ZMW\)/), "8500");
      await t.click(e.getByRole("button", { name: "Save Entry" }), { after: 1800 });
      await t.say("Download Statement saves the property statement as a PDF.");
      await t.scroll(p.getByRole("link", { name: /Download Statement/ }));
      await t.point(p.getByRole("link", { name: /Download Statement/ }), { hold: 1500 });
      await t.unring();
    },
    endTitle: "Next: notices",
    endText: "Video M07 shows how to publish a notice.",
  },
  {
    code: "M07",
    slug: "manager-publishing-notices",
    role: "manager",
    title: "Publishing notices to tenants",
    summary: "Reach all tenants of a property, or only those in arrears",
    start: "/manager/notices",
    async run(t) {
      const p = t.page;
      await t.say("Notices and Queries covers every property. Each property also has its own copy.");
      await t.say("To publish a notice, use Create Property Notice.");
      const form = p.locator("form").filter({ has: p.getByRole("button", { name: "Publish Notice" }) });
      await t.scroll(form);
      await t.type(form.getByLabel("Title *"), "Water shut-off on Saturday");
      const riverside = await form.getByLabel("Property *").locator("option", { hasText: "Riverside Mall" }).first().getAttribute("value");
      await t.select(form.getByLabel("Property *"), riverside);
      await t.select(form.getByLabel("Type *"), "Maintenance");
      await t.say("Audience: all tenants of the property, or only tenants in arrears.");
      await t.select(form.getByLabel("Audience *"), "ALL_TENANTS");
      await t.type(form.getByLabel("Message *"), "Water will be off from 07:00 to 12:00 on Saturday for tank cleaning.", { delay: 30 });
      const exp = new Date();
      exp.setDate(exp.getDate() + 7);
      await form.getByLabel("Expiry date").fill(isoDate(exp));
      await t.say("An expiry date hides the notice once it no longer applies. Attachments are optional.");
      await t.point(form.getByLabel("Expiry date"), { hold: 1000 });
      await t.click(form.getByRole("button", { name: "Publish Notice" }), { after: 1800 });
      await t.say("Tenants are notified in the portal and by email. The notice joins the list.");
      await t.scroll(p.getByText("Water shut-off on Saturday").first());
      await t.point(p.locator("tr").filter({ hasText: "Water shut-off on Saturday" }).first(), { hold: 1800 });
      await t.unring();
      await t.note("The eye icon previews a notice; the pencil edits it.");
    },
    endTitle: "Next: accounts",
    endText: "Video M08 covers confirming payments and billing.",
  },
  {
    code: "M08",
    slug: "manager-accounts-and-bank-transfers",
    role: "manager",
    title: "Accounts: confirming transfers and billing",
    summary: "Confirm bank transfers, track collections and run billing",
    start: "/manager/accounts",
    async run(t) {
      const p = t.page;
      await t.say("Accounts covers money across all properties. Filter by property at the top.");
      await t.say("Bank transfers that tenants have reported wait here for confirmation.");
      await t.scroll(p.getByRole("button", { name: "Confirm received" }).first());
      await t.say("Check your bank statement first. If the money arrived, select Confirm received.");
      await t.click(p.getByRole("button", { name: "Confirm received" }).first(), { after: 1800 });
      await t.say("A receipt is issued and the tenant is notified. Not received rejects it.");
      await t.say("Below: collection performance, results by property and ageing of unpaid rent.");
      await t.scroll(p.getByText("Ageing of Outstanding Rentals").first());
      await t.scroll(p.getByText("Recent Payments").first());
      await t.say("Billing Run: invoices are created automatically each day. You can also run a month by hand.");
      await t.scroll(p.getByRole("button", { name: "Generate" }));
      await t.click(p.getByRole("button", { name: "Generate" }), { after: 1800 });
      await t.say("Existing invoices are never duplicated, so running it again is safe.");
      await t.top();
      await t.point(p.getByRole("link", { name: /Download Report/ }), { hold: 1400 });
      await t.unring();
      await t.note("Download Report saves the accounts report.");
    },
    endTitle: "Next: approvals",
    endText: "Video M09 shows how to decide tenant change requests.",
  },
  {
    code: "M09",
    slug: "manager-approvals",
    role: "manager",
    title: "Approving tenant change requests",
    summary: "Business name, type and sign-in email changes",
    start: "/manager/approvals",
    async run(t) {
      const p = t.page;
      await t.say("Tenants' requests to change business name, type or sign-in email wait here.");
      await t.say("Add a note for the tenant if you like, then Approve to apply the change.");
      const row = p.locator("form").filter({ has: p.getByRole("button", { name: "Approve" }) }).first();
      await t.type(row.getByPlaceholder("Note to tenant (optional)"), "Approved, thank you.");
      await t.click(row.getByRole("button", { name: "Approve" }), { after: 1800 });
      await t.say("Decline leaves the details unchanged. Either way the tenant is notified.");
      await t.scroll(p.getByText("Recently decided").first());
      await t.say("Decided requests move to Recently decided.");
    },
    endTitle: "Next: queries",
    endText: "Video M10 shows how to answer a tenant query.",
  },
  {
    code: "M10",
    slug: "manager-answering-queries",
    role: "manager",
    title: "Answering tenant queries",
    summary: "Reply, prioritise and resolve",
    start: "/manager/notices",
    async run(t) {
      const p = t.page;
      await t.say("Tenant Queries lists every query with property, tenant, priority and status.");
      await t.scroll(p.getByText("Tenant Queries").first());
      await t.say("Open a query to read the conversation.");
      await t.click(p.locator("tr").filter({ hasText: "Air conditioner not cooling" }).getByRole("link").last(), { after: 300 });
      await t.waitUrl(/\/manager\/queries\//);
      await t.say("Type your response, set the status and priority, then Send & Update.");
      await t.type(p.getByPlaceholder("Write your response…"), "A technician will attend tomorrow at 08:00.", { delay: 35 });
      await t.select(p.getByLabel("Status"), { label: "In Progress" });
      await t.select(p.getByLabel("Priority"), { label: "High" });
      await t.click(p.getByRole("button", { name: /Send & Update/ }), { after: 1800 });
      await t.say("The tenant is notified. Set the status to Resolved once the work is done.");
    },
    endTitle: "Next: reports",
    endText: "Video M11 covers reports and compliance.",
  },
  {
    code: "M11",
    slug: "manager-reports-and-compliance",
    role: "manager",
    title: "Reports and compliance",
    summary: "Portfolio performance and downloadable reports",
    start: "/manager/reports",
    async run(t) {
      const p = t.page;
      await t.say("Reports summarises the whole portfolio: occupancy, collections and turnover.");
      await t.scroll(p.getByText("Rental Collection Trend").first());
      await t.scroll(p.getByText("Compliance Summary").first());
      await t.say("Recommended Reports downloads each report as a PDF or a spreadsheet (CSV).");
      await t.scroll(p.getByText("Recommended Reports").first());
      await t.point(p.getByRole("link", { name: "PDF" }).first(), { hold: 1300 });
      await t.point(p.getByRole("link", { name: "CSV" }).first(), { hold: 1300 });
      await t.unring();
      await t.say("The Compliance Register lists every requirement and its next due date.");
      await t.scroll(p.getByText("Compliance Register").first());
    },
    endTitle: "Manager videos complete",
    endText: "Administrators continue with A01.",
  },
];
