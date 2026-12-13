import Link from "next/link";
import { notFound } from "next/navigation";
import { Store, User, Wallet, Maximize2, BarChart3, FileText, MessageSquare, Download, Upload, Mail, PlusCircle, Receipt, Building2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { tenantBalance, tenantStatement, overdueAmount } from "@/lib/billing";
import { fmtDate, fmtPeriod, label, leaseDuration, periodOf, zmw, lastPeriods } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { QUERY_TYPES } from "@/lib/constants";
import { PageHeader, Card, StatusBadge, Field, Empty } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { SubmitButton } from "@/components/SubmitButton";
import {
  recordPaymentAction, createInvoiceAction, voidInvoiceAction, sendTenantMessageAction, staffLogQueryAction, updateTenantAction,
  uploadLeaseDocAction, addLeaseAction, endLeaseAction, renewLeaseAction, reversePaymentAction, confirmPaymentAction, rejectPaymentAction,
} from "@/lib/actions/manager";

export const metadata = { title: "Tenant Profile" };

export default async function TenantProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ months?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const months = [3, 6, 12, 24].includes(Number((await searchParams).months)) ? Number((await searchParams).months) : 12;
  const tenant = await db.tenant.findUnique({
    where: { id },
    include: {
      user: true,
      leases: { include: { unit: { include: { property: true } } }, orderBy: { startDate: "desc" } },
      queries: { orderBy: { createdAt: "desc" }, take: 8 },
      salesReports: { orderBy: { period: "desc" }, take: 6 },
    },
  });
  if (!tenant) notFound();
  const from = new Date(new Date().getFullYear(), new Date().getMonth() - months + 1, 1);
  const [balance, overdue, statement, invoices, payments, vacantUnits] = await Promise.all([
    tenantBalance(id),
    overdueAmount(id),
    tenantStatement(id, from),
    db.invoice.findMany({ where: { tenantId: id }, orderBy: { dueDate: "desc" }, take: 24 }),
    db.payment.findMany({ where: { tenantId: id }, orderBy: { createdAt: "desc" }, take: 24 }),
    db.unit.findMany({ where: { leases: { none: { status: "ACTIVE" } } }, include: { property: true }, orderBy: [{ property: { name: "asc" } }, { code: "asc" }] }),
  ]);
  const active = tenant.leases.filter((l) => l.status === "ACTIVE");
  const primary = active[0] ?? tenant.leases[0];
  const monthlyRent = active.reduce((s, l) => s + l.monthlyRent, 0);
  const service = active.reduce((s, l) => s + l.serviceCharge, 0);
  const area = active.reduce((s, l) => s + l.unit.sqm, 0);
  const sales = [...tenant.salesReports].reverse();
  const growth = sales.length >= 2 && sales[0].amount ? ((sales[sales.length - 1].amount - sales[0].amount) / sales[0].amount) * 100 : null;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        title={`Tenant Profile – ${tenant.businessName}`}
        subtitle="Complete tenant information, account, lease and query details."
        crumbs={[
          { href: "/manager", label: "Dashboard" },
          { href: "/manager/properties", label: "Properties" },
          ...(primary ? [{ href: `/manager/properties/${primary.unit.propertyId}/tenants`, label: primary.unit.property.name }] : []),
          { label: tenant.businessName },
        ]}
        actions={
          <>
            <Modal label={<><Wallet className="h-4 w-4" /> Record Payment</>} title="Record a payment received outside the portal" className="btn-primary btn-sm">
              <form action={recordPaymentAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="tenantId" value={id} />
                <Field label="Amount (ZMW) *"><input name="amount" type="number" step="0.01" min="0.01" defaultValue={balance > 0 ? balance : ""} required className="input" /></Field>
                <Field label="Method *">
                  <select name="method" className="input" required>
                    {["CASH", "CHEQUE", "BANK_TRANSFER", "MOBILE_MONEY", "VISA", "OTHER"].map((m) => <option key={m} value={m}>{label(m)}</option>)}
                  </select>
                </Field>
                <Field label="Date received"><input name="paidAt" type="date" defaultValue={today} className="input" /></Field>
                <Field label="Reference (cheque/bank ref)"><input name="reference" className="input" /></Field>
                <div className="sm:col-span-2"><Field label="Notes"><input name="notes" className="input" /></Field></div>
                <div className="sm:col-span-2"><SubmitButton>Record Payment & Issue Receipt</SubmitButton></div>
              </form>
            </Modal>
            <Modal label={<><PlusCircle className="h-4 w-4" /> Issue Invoice</>} title="Issue an invoice / charge">
              <form action={createInvoiceAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="tenantId" value={id} />
                <div className="sm:col-span-2"><Field label="Description *"><input name="description" required placeholder="e.g. Security deposit, Penalty, Utilities recovery" className="input" /></Field></div>
                <Field label="Amount (ZMW) *"><input name="amount" type="number" step="0.01" min="0.01" required className="input" /></Field>
                <Field label="Period">
                  <select name="period" defaultValue={periodOf()} className="input">{lastPeriods(6, new Date(new Date().getFullYear(), new Date().getMonth() + 2, 1)).reverse().map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}</select>
                </Field>
                <Field label="Due date" hint="Blank = standard rent due day"><input name="dueDate" type="date" className="input" /></Field>
                <Field label="Link to lease (monthly rent only)" hint="Leave blank for once-off charges">
                  <select name="leaseId" className="input" defaultValue=""><option value="">— Separate charge —</option>{active.map((l) => <option key={l.id} value={l.id}>{l.agreementNo} · Shop {l.unit.code}</option>)}</select>
                </Field>
                <div className="sm:col-span-2"><SubmitButton>Issue Invoice</SubmitButton></div>
              </form>
            </Modal>
            <Modal label={<><Mail className="h-4 w-4" /> Send Notice</>} title={`Send notice to ${tenant.businessName}`}>
              <form action={sendTenantMessageAction} className="space-y-3">
                <input type="hidden" name="tenantId" value={id} />
                <Field label="Title *"><input name="title" required className="input" /></Field>
                <Field label="Message *"><textarea name="message" rows={4} required className="input" /></Field>
                <p className="text-xs text-muted">Delivered to the tenant&apos;s portal notifications and by email.</p>
                <SubmitButton>Send</SubmitButton>
              </form>
            </Modal>
            <Modal label={<><MessageSquare className="h-4 w-4" /> Log Query</>} title="Log a query on behalf of the tenant">
              <form action={staffLogQueryAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="tenantId" value={id} />
                <Field label="Type"><select name="type" className="input">{QUERY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                <Field label="Priority"><select name="priority" defaultValue="MEDIUM" className="input"><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></Field>
                <div className="sm:col-span-2"><Field label="Subject *"><input name="subject" required className="input" /></Field></div>
                <div className="sm:col-span-2"><Field label="Details *"><textarea name="message" rows={3} required className="input" /></Field></div>
                <div className="sm:col-span-2"><SubmitButton>Log Query</SubmitButton></div>
              </form>
            </Modal>
          </>
        }
      />

      <div className="mb-5 grid gap-4 lg:grid-cols-4">
        <div className="card-pad flex gap-3">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-brand-light text-brand"><Store className="h-9 w-9" /></div>
          <div className="space-y-1 text-sm">
            <h2 className="text-lg font-bold text-brand">{tenant.businessName}</h2>
            {active.map((l) => <div key={l.id} className="flex items-center gap-1.5"><Store className="h-3.5 w-3.5 text-brand" /> Shop {l.unit.code} · {l.unit.property.name}</div>)}
            <div className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-brand" /> {tenant.businessType || "—"}</div>
          </div>
        </div>
        <Card title="Tenant Information" icon={<User className="h-4 w-4" />} bodyClass="p-4" actions={
          <Modal label="Edit" title="Edit tenant" wide>
            <form action={updateTenantAction} className="grid gap-3 md:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <Field label="Business name"><input name="businessName" defaultValue={tenant.businessName} required className="input" /></Field>
              <Field label="Business type"><input name="businessType" defaultValue={tenant.businessType} className="input" /></Field>
              <Field label="Contact person"><input name="contactPerson" defaultValue={tenant.contactPerson} className="input" /></Field>
              <Field label="Email (login)"><input name="email" type="email" defaultValue={tenant.email} required className="input" /></Field>
              <Field label="Primary phone"><input name="primaryPhone" defaultValue={tenant.primaryPhone} className="input" /></Field>
              <Field label="Alternative phone"><input name="altPhone" defaultValue={tenant.altPhone} className="input" /></Field>
              <Field label="Status" hint="Inactive tenants cannot log in"><select name="status" defaultValue={tenant.status} className="input"><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>
              <div className="md:col-span-2"><SubmitButton>Save</SubmitButton></div>
            </form>
          </Modal>
        }>
          <dl className="grid grid-cols-[110px_1fr] gap-1 text-xs">
            <dt className="text-muted">Contact Person:</dt><dd>{tenant.contactPerson || "—"}</dd>
            <dt className="text-muted">Primary Contact:</dt><dd>{tenant.primaryPhone || "—"}</dd>
            <dt className="text-muted">Alt. Contact:</dt><dd>{tenant.altPhone || "—"}</dd>
            <dt className="text-muted">Email:</dt><dd className="truncate">{tenant.email}</dd>
            <dt className="text-muted">Last login:</dt><dd>{tenant.user?.lastLoginAt ? fmtDate(tenant.user.lastLoginAt) : "Never"}</dd>
          </dl>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Account Status <StatusBadge status={tenant.status} /></span>} bodyClass="p-4">
          <dl className="grid grid-cols-[90px_1fr] gap-1 text-xs">
            <dt className="text-muted">Account No.:</dt><dd>{tenant.accountNo}</dd>
            <dt className="text-muted">Status:</dt><dd className={overdue > 0 ? "font-semibold text-accent" : "font-semibold text-emerald-700"}>{overdue > 0 ? "In Arrears" : "In Good Standing"}</dd>
            {overdue > 0 && <><dt className="text-muted">Arrears:</dt><dd className="font-bold text-accent">{zmw(overdue)}</dd></>}
            <dt className="text-muted">Balance:</dt><dd className="font-bold">{balance > 0 ? zmw(balance) : balance < 0 ? `${zmw(-balance)} CR` : "ZMW 0.00"}</dd>
            <dt className="text-muted">Since:</dt><dd>{fmtDate(tenant.since)}</dd>
          </dl>
        </Card>
        <Card title="Rental Details" icon={<Maximize2 className="h-4 w-4" />} bodyClass="p-4">
          <dl className="grid grid-cols-[1fr_auto] gap-1 text-xs">
            <dt className="text-muted">Area Rented:</dt><dd>{area} m²</dd>
            <dt className="text-muted">Monthly Rent:</dt><dd>{zmw(monthlyRent)}</dd>
            <dt className="text-muted">Service Charge:</dt><dd>{zmw(service)}</dd>
            <dt className="border-t border-line pt-1 font-bold">Total Monthly:</dt><dd className="border-t border-line pt-1 font-bold">{zmw(monthlyRent + service)}</dd>
          </dl>
        </Card>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card title={<span className="flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Business Sales <span className="text-xs font-normal text-muted">(Self-Reported)</span></span>}>
          {sales.length === 0 ? <p className="text-sm text-muted">The tenant has not reported any sales figures.</p> : (
            <div className="flex flex-wrap items-center gap-4">
              {sales.slice(-3).map((s) => <div key={s.id} className="text-center"><div className="text-xs text-muted">{fmtPeriod(s.period)}</div><div className="font-bold text-brand">{zmw(s.amount)}</div></div>)}
              {growth !== null && <div className={`text-sm font-bold ${growth >= 0 ? "text-emerald-600" : "text-accent"}`}>{growth >= 0 ? "▲" : "▼"} {growth.toFixed(1)}%<div className="text-[10px] font-normal text-muted">({fmtPeriod(sales[0].period)} – {fmtPeriod(sales[sales.length - 1].period)})</div></div>}
            </div>
          )}
        </Card>

        <Card title="Lease Agreement(s)" icon={<FileText className="h-4 w-4" />} bodyClass="" actions={
          <Modal label={<><PlusCircle className="h-3.5 w-3.5" /> Add Lease</>} title="Add a lease for this tenant" wide>
            <form action={addLeaseAction} className="grid gap-3 md:grid-cols-2">
              <input type="hidden" name="tenantId" value={id} />
              <Field label="Shop / unit *">
                <select name="unitId" required className="input">{vacantUnits.map((u) => <option key={u.id} value={u.id}>{u.property.name} · Shop {u.code} · {u.sqm} m²</option>)}</select>
              </Field>
              <Field label="Lease document"><input name="document" type="file" accept=".pdf,image/*" className="input py-1.5" /></Field>
              <Field label="Start date *"><input name="startDate" type="date" required defaultValue={today} className="input" /></Field>
              <Field label="End date *"><input name="endDate" type="date" required className="input" /></Field>
              <Field label="Monthly rent" hint="Blank = unit list rent"><input name="monthlyRent" type="number" step="0.01" className="input" /></Field>
              <Field label="Service charge" hint="Blank = unit default"><input name="serviceCharge" type="number" step="0.01" className="input" /></Field>
              <div className="md:col-span-2"><SubmitButton>Create Lease</SubmitButton></div>
            </form>
          </Modal>
        }>
          {tenant.leases.length === 0 ? <Empty>No leases.</Empty> : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Agreement No.</th><th>Shop</th><th>Lease Period</th><th>Duration</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {tenant.leases.map((l) => (
                    <tr key={l.id}>
                      <td className="font-medium">{l.agreementNo}</td>
                      <td>{l.unit.code}</td>
                      <td className="whitespace-nowrap">{fmtDate(l.startDate)} – {fmtDate(l.endDate)}</td>
                      <td>{leaseDuration(l.startDate, l.endDate)}</td>
                      <td><StatusBadge status={l.status} /></td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {l.documentPath && <a href={fileUrl(l.documentPath)!} target="_blank" className="btn-outline btn-sm"><Download className="h-3.5 w-3.5" /> Download</a>}
                          <Modal label={<Upload className="h-3.5 w-3.5" />} title={`Upload signed lease – ${l.agreementNo}`} className="btn-ghost btn-sm">
                            <form action={uploadLeaseDocAction} className="space-y-3">
                              <input type="hidden" name="leaseId" value={l.id} />
                              <input name="document" type="file" required accept=".pdf,image/*" className="input py-1.5" />
                              <SubmitButton>Upload</SubmitButton>
                            </form>
                          </Modal>
                          {l.status !== "TERMINATED" && (
                            <Modal label="Renew/Edit" title={`Renew or update ${l.agreementNo}`} className="btn-ghost btn-sm">
                              <form action={renewLeaseAction} className="grid gap-3 sm:grid-cols-3">
                                <input type="hidden" name="leaseId" value={l.id} />
                                <Field label="New end date"><input name="endDate" type="date" required className="input" /></Field>
                                <Field label="Monthly rent"><input name="monthlyRent" type="number" step="0.01" defaultValue={l.monthlyRent} className="input" /></Field>
                                <Field label="Service charge"><input name="serviceCharge" type="number" step="0.01" defaultValue={l.serviceCharge} className="input" /></Field>
                                <div className="sm:col-span-3"><SubmitButton>Save</SubmitButton></div>
                              </form>
                            </Modal>
                          )}
                          {l.status === "ACTIVE" && (
                            <Modal label="Terminate" title={`Terminate ${l.agreementNo}`} className="btn-ghost btn-sm text-accent">
                              <form action={endLeaseAction} className="space-y-3">
                                <input type="hidden" name="leaseId" value={l.id} />
                                <Field label="Termination date"><input name="endDate" type="date" defaultValue={today} className="input" /></Field>
                                <p className="text-xs text-muted">The shop becomes vacant and no further monthly invoices are generated for this lease.</p>
                                <SubmitButton className="btn-accent" confirm="Terminate this lease?">Terminate Lease</SubmitButton>
                              </form>
                            </Modal>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mb-5 grid gap-5 2xl:grid-cols-2">
        <Card
          title="Account Statement"
          icon={<FileText className="h-4 w-4" />}
          bodyClass=""
          actions={
            <div className="flex items-center gap-1 text-xs">
              {[3, 6, 12, 24].map((m) => <Link key={m} href={`?months=${m}`} className={`rounded px-2 py-1 font-semibold ${m === months ? "bg-brand text-white" : "text-brand hover:bg-brand-light"}`}>{m}m</Link>)}
              <a href={`/api/docs/statement?tenantId=${id}&months=${months}`} className="btn-outline btn-sm ml-2"><Download className="h-3.5 w-3.5" /> Download Statement</a>
            </div>
          }
        >
          <div className="grid grid-cols-3 border-b border-line text-center text-sm">
            <div className="p-3"><div className="text-xs text-muted">Total Billed</div><b>{zmw(statement.totalDebit)}</b></div>
            <div className="p-3"><div className="text-xs text-muted">Total Paid</div><b>{zmw(statement.totalCredit)}</b></div>
            <div className="p-3"><div className="text-xs text-muted">Outstanding Balance</div><b className={statement.closing > 0 ? "text-accent" : "text-brand"}>{zmw(statement.closing)}</b></div>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Ref</th><th>Description</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr></thead>
              <tbody>
                {[...statement.lines].reverse().map((l, i) => (
                  <tr key={i}><td className="whitespace-nowrap">{fmtDate(l.date)}</td><td>{l.ref}</td><td className="text-xs">{l.description}</td><td className="text-right">{l.debit ? zmw(l.debit, false) : ""}</td><td className="text-right">{l.credit ? zmw(l.credit, false) : ""}</td><td className="text-right">{zmw(l.balance, false)}</td></tr>
                ))}
                <tr><td colSpan={5} className="text-xs text-muted">Opening balance ({fmtDate(from)})</td><td className="text-right">{zmw(statement.opening, false)}</td></tr>
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Queries" icon={<MessageSquare className="h-4 w-4" />} bodyClass="" actions={<Link href={`/manager/notices?tab=queries&q=${encodeURIComponent(tenant.businessName)}`} className="text-sm font-semibold text-brand hover:underline">View All Queries →</Link>}>
          {tenant.queries.length === 0 ? <Empty>No queries.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Ref. No.</th><th>Subject</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {tenant.queries.map((q) => (
                  <tr key={q.id}><td className="font-medium">{q.ref}</td><td className="max-w-[220px] truncate">{q.subject}</td><td className="whitespace-nowrap">{fmtDate(q.createdAt)}</td><td><StatusBadge status={q.status} /></td><td><Link href={`/manager/queries/${q.id}`} className="btn-outline btn-sm">View</Link></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div className="grid gap-5 2xl:grid-cols-2">
        <Card title="Invoices" icon={<FileText className="h-4 w-4" />} bodyClass="max-h-96 overflow-auto">
          {invoices.length === 0 ? <Empty>No invoices.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Invoice</th><th>Period</th><th className="text-right">Amount</th><th className="text-right">Paid</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td className="font-medium" title={i.description}>{i.number}</td><td>{fmtPeriod(i.period)}</td>
                    <td className="text-right">{zmw(i.amount, false)}</td><td className="text-right">{zmw(i.amountPaid, false)}</td>
                    <td><StatusBadge status={i.status} /></td>
                    <td className="whitespace-nowrap">
                      <a href={`/api/docs/invoice/${i.id}`} className="btn-ghost btn-sm"><Download className="h-3.5 w-3.5" /></a>
                      {i.status !== "VOID" && (
                        <form action={voidInvoiceAction} className="inline">
                          <input type="hidden" name="invoiceId" value={i.id} />
                          <SubmitButton className="btn-ghost btn-sm text-accent" confirm={`Void invoice ${i.number}? Payments will be re-allocated.`}>Void</SubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Payments" icon={<Receipt className="h-4 w-4" />} bodyClass="max-h-96 overflow-auto">
          {payments.length === 0 ? <Empty>No payments.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Method</th><th>Ref / Receipt</th><th className="text-right">Amount</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{fmtDate(p.paidAt ?? p.createdAt)}</td>
                    <td>{label(p.method)}<div className="text-[10px] text-muted">{p.channel === "MANUAL" ? "Recorded by staff" : "Portal"}</div></td>
                    <td className="text-xs">{p.receiptNo ?? p.reference}<div className="text-muted">{p.notes}</div></td>
                    <td className="text-right">{zmw(p.amount, false)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td className="whitespace-nowrap">
                      {p.status === "COMPLETED" && (
                        <>
                          <a href={`/api/docs/receipt/${p.id}`} className="btn-ghost btn-sm"><Download className="h-3.5 w-3.5" /></a>
                          <Modal label="Reverse" title="Reverse payment" className="btn-ghost btn-sm text-accent">
                            <form action={reversePaymentAction} className="space-y-3">
                              <input type="hidden" name="paymentId" value={p.id} />
                              <Field label="Reason *"><input name="reason" required placeholder="e.g. Cheque bounced, duplicate entry" className="input" /></Field>
                              <SubmitButton className="btn-accent">Reverse Payment</SubmitButton>
                            </form>
                          </Modal>
                        </>
                      )}
                      {p.status === "PENDING" && (
                        <div className="flex gap-1">
                          <form action={confirmPaymentAction}><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="back" value={`/manager/tenants/${id}`} /><SubmitButton className="btn-primary btn-sm">Confirm</SubmitButton></form>
                          <form action={rejectPaymentAction}><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="back" value={`/manager/tenants/${id}`} /><SubmitButton className="btn-ghost btn-sm text-accent" confirm="Mark as not received?">Reject</SubmitButton></form>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
