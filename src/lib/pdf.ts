import "server-only";
import PDFDocument from "pdfkit";
import { fmtDate, fmtPeriod, zmw, label } from "./format";
import type { Settings } from "./settings";
import type { StatementLine } from "./billing";
import { onlinePaymentsEnabled } from "./payments";

const BLUE = "#0b2a7a";
const RED = "#c8102e";
const GREY = "#5b6475";

type Doc = PDFKit.PDFDocument;

function toBuffer(build: (doc: Doc) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    build(doc);
    // footer page numbers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor(GREY).text(`Page ${i + 1} of ${range.count}`, 48, doc.page.height - 40, { align: "center", width: doc.page.width - 96, lineBreak: false });
    }
    doc.end();
  });
}

function header(doc: Doc, s: Settings, title: string) {
  // House mark
  doc.save();
  doc.polygon([48, 70], [70, 50], [92, 70]).fill(RED);
  doc.rect(55, 70, 30, 18).fill(RED);
  doc.rect(66, 76, 8, 12).fill("#ffffff");
  doc.restore();
  doc.font("Helvetica-Bold").fontSize(18).fillColor(BLUE).text("REALTY PROJECT SALES", 102, 52);
  doc.font("Helvetica").fontSize(7).fillColor(RED).text("R E L I A B L E   P R O P E R T Y   P R O F E S S I O N A L S", 102, 74);
  doc.fontSize(8).fillColor(GREY).text(`${s.companyAddress}\n${s.companyPhone1} | ${s.companyPhone2} | ${s.companyEmail} | ${s.zieaNo}`, 300, 52, { width: 247, align: "right" });
  doc.moveTo(48, 100).lineTo(320, 100).lineWidth(3).stroke(BLUE);
  doc.moveTo(320, 100).lineTo(547, 100).lineWidth(3).stroke(RED);
  doc.font("Helvetica-Bold").fontSize(20).fillColor(BLUE).text(title, 48, 118);
  doc.moveDown(0.5);
}

function kv(doc: Doc, x: number, y: number, rows: [string, string][], w = 240) {
  let yy = y;
  for (const [k, v] of rows) {
    doc.font("Helvetica").fontSize(9).fillColor(GREY).text(k, x, yy, { width: 90 });
    doc.font("Helvetica-Bold").fillColor("#111").text(v, x + 92, yy, { width: w - 92 });
    yy += 15;
  }
  return yy;
}

type Col = { header: string; width: number; align?: "left" | "right" | "center" };

export function table(doc: Doc, cols: Col[], rows: string[][], startY?: number) {
  let y = startY ?? doc.y + 8;
  const x0 = 48;
  const drawHeader = () => {
    doc.rect(x0, y, cols.reduce((s, c) => s + c.width, 0), 20).fill(BLUE);
    let x = x0;
    for (const c of cols) {
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#fff").text(c.header, x + 5, y + 6, { width: c.width - 10, align: c.align ?? "left", lineBreak: false });
      x += c.width;
    }
    y += 20;
  };
  drawHeader();
  rows.forEach((r, ri) => {
    const h = Math.max(18, ...r.map((cell, i) => doc.font("Helvetica").fontSize(8.5).heightOfString(cell, { width: cols[i].width - 10 }) + 8));
    if (y + h > doc.page.height - 60) {
      doc.addPage();
      y = 48;
      drawHeader();
    }
    if (ri % 2 === 1) doc.rect(x0, y, cols.reduce((s, c) => s + c.width, 0), h).fill("#f2f5fb");
    let x = x0;
    r.forEach((cell, i) => {
      doc.font("Helvetica").fontSize(8.5).fillColor("#111").text(cell, x + 5, y + 5, { width: cols[i].width - 10, align: cols[i].align ?? "left" });
      x += cols[i].width;
    });
    y += h;
  });
  doc.y = y + 8;
  doc.x = x0;
  return y;
}

type TenantInfo = { businessName: string; accountNo: string; email: string; primaryPhone: string; contactPerson: string };

export function invoicePdf(
  s: Settings,
  inv: { number: string; period: string; description: string; amount: number; amountPaid: number; dueDate: Date; issuedAt: Date; status: string },
  tenant: TenantInfo,
  unit: { code: string; sqm: number; propertyName: string } | null,
) {
  return toBuffer((doc) => {
    header(doc, s, "TAX INVOICE");
    const y = doc.y + 6;
    doc.font("Helvetica-Bold").fontSize(10).fillColor(BLUE).text("Bill To", 48, y);
    kv(doc, 48, y + 16, [
      ["Business", tenant.businessName],
      ["Contact", tenant.contactPerson || "—"],
      ["Account No.", tenant.accountNo],
      ["Email", tenant.email],
      ["Phone", tenant.primaryPhone || "—"],
    ]);
    kv(doc, 307, y + 16, [
      ["Invoice No.", inv.number],
      ["Period", fmtPeriod(inv.period)],
      ["Issue Date", fmtDate(inv.issuedAt)],
      ["Due Date", fmtDate(inv.dueDate)],
      ["Status", label(inv.status)],
    ]);
    doc.y = y + 110;
    table(
      doc,
      [
        { header: "Description", width: 280 },
        { header: "Premises", width: 120 },
        { header: "Amount (ZMW)", width: 99, align: "right" },
      ],
      [[inv.description, unit ? `Shop ${unit.code} · ${unit.sqm} m²\n${unit.propertyName}` : "—", zmw(inv.amount, false)]],
    );
    const tx = 347;
    let ty = doc.y + 4;
    for (const [k, v, bold] of [
      ["Subtotal", zmw(inv.amount), false],
      ["Paid", zmw(inv.amountPaid), false],
      ["Amount Due", zmw(inv.amount - inv.amountPaid), true],
    ] as [string, string, boolean][]) {
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 11 : 9.5).fillColor(bold ? RED : "#111");
      doc.text(k, tx, ty, { width: 100 });
      doc.text(v, tx + 100, ty, { width: 100, align: "right" });
      ty += bold ? 18 : 15;
    }
    doc.y = ty + 20;
    doc.font("Helvetica-Bold").fontSize(10).fillColor(BLUE).text("How to pay", 48);
    doc.font("Helvetica").fontSize(9).fillColor("#111").text(
      `${onlinePaymentsEnabled() ? "Pay online via the tenant portal (Visa or Mobile Money – MTN / Airtel), or by bank transfer" : "Pay by bank transfer"}:\n${s.bankDetails}\nPlease use the invoice number ${inv.number} as your payment reference.`,
      { width: 499 },
    );
  });
}

export function receiptPdf(
  s: Settings,
  p: { receiptNo: string | null; amount: number; method: string; reference: string; paidAt: Date | null; providerRef: string | null },
  tenant: TenantInfo,
  balanceAfter: number,
) {
  return toBuffer((doc) => {
    header(doc, s, "OFFICIAL RECEIPT");
    const y = doc.y + 6;
    kv(doc, 48, y, [
      ["Received From", tenant.businessName],
      ["Account No.", tenant.accountNo],
      ["Contact", tenant.contactPerson || "—"],
    ]);
    kv(doc, 307, y, [
      ["Receipt No.", p.receiptNo ?? "—"],
      ["Date", fmtDate(p.paidAt)],
      ["Method", label(p.method)],
      ["Reference", p.reference || p.providerRef || "—"],
    ]);
    doc.y = y + 80;
    doc.roundedRect(48, doc.y, 499, 60, 6).fill("#eef3ff");
    doc.font("Helvetica").fontSize(10).fillColor(GREY).text("Amount Received", 64, doc.y + 12);
    doc.font("Helvetica-Bold").fontSize(22).fillColor(BLUE).text(zmw(p.amount), 64, doc.y + 2);
    doc.y += 40;
    doc.font("Helvetica").fontSize(10).fillColor("#111").text(
      `Account balance after this payment: ${balanceAfter > 0 ? `${zmw(balanceAfter)} outstanding` : balanceAfter < 0 ? `${zmw(-balanceAfter)} in credit` : "ZMW 0.00 (settled)"}`,
      48,
    );
    doc.moveDown(2).fontSize(9).fillColor(GREY).text("Thank you for your payment. This receipt was generated electronically and is valid without a signature.");
  });
}

export function statementPdf(
  s: Settings,
  tenant: TenantInfo,
  st: { opening: number; lines: StatementLine[]; totalDebit: number; totalCredit: number; closing: number },
  from: Date,
  to: Date,
) {
  return toBuffer((doc) => {
    header(doc, s, "STATEMENT OF ACCOUNT");
    const y = doc.y + 6;
    kv(doc, 48, y, [
      ["Tenant", tenant.businessName],
      ["Account No.", tenant.accountNo],
      ["Email", tenant.email],
    ]);
    kv(doc, 307, y, [
      ["Period", `${fmtDate(from)} – ${fmtDate(to)}`],
      ["Opening Bal.", zmw(st.opening)],
      ["Closing Bal.", zmw(st.closing)],
    ]);
    doc.y = y + 60;
    table(
      doc,
      [
        { header: "Date", width: 65 },
        { header: "Ref", width: 85 },
        { header: "Description", width: 155 },
        { header: "Debit", width: 65, align: "right" },
        { header: "Credit", width: 64, align: "right" },
        { header: "Balance", width: 65, align: "right" },
      ],
      [
        ["", "", "Opening balance", "", "", zmw(st.opening, false)],
        ...st.lines.map((l) => [
          fmtDate(l.date),
          l.ref,
          l.description,
          l.debit ? zmw(l.debit, false) : "",
          l.credit ? zmw(l.credit, false) : "",
          zmw(l.balance, false),
        ]),
        ["", "", "Totals / Closing balance", zmw(st.totalDebit, false), zmw(st.totalCredit, false), zmw(st.closing, false)],
      ],
    );
    doc.moveDown().font("Helvetica-Bold").fontSize(11).fillColor(st.closing > 0 ? RED : BLUE).text(
      st.closing > 0 ? `Amount due: ${zmw(st.closing)}` : st.closing < 0 ? `Credit balance: ${zmw(-st.closing)}` : "Account fully settled",
    );
  });
}

/** Generic tabular report. */
export function reportPdf(s: Settings, title: string, subtitle: string, cols: Col[], rows: string[][], summary: [string, string][] = []) {
  return toBuffer((doc) => {
    header(doc, s, title);
    doc.font("Helvetica").fontSize(9).fillColor(GREY).text(subtitle, 48);
    if (summary.length) {
      doc.moveDown(0.5);
      kv(doc, 48, doc.y, summary, 400);
      doc.y += 4;
    }
    table(doc, cols, rows);
  });
}

export function propertyStatementPdf(
  s: Settings,
  propertyName: string,
  period: string,
  income: [string, number][],
  expenses: [string, number][],
) {
  return toBuffer((doc) => {
    header(doc, s, "PROPERTY STATEMENT OF ACCOUNTS");
    doc.font("Helvetica").fontSize(10).fillColor(GREY).text(`${propertyName} · ${fmtPeriod(period)}`, 48);
    const ti = income.reduce((a, [, v]) => a + v, 0);
    const te = expenses.reduce((a, [, v]) => a + v, 0);
    table(
      doc,
      [
        { header: "Income", width: 380 },
        { header: "Amount (ZMW)", width: 119, align: "right" },
      ],
      [...income.map(([k, v]) => [k, zmw(v, false)]), ["Total Income", zmw(ti, false)]],
    );
    table(
      doc,
      [
        { header: "Expenses", width: 380 },
        { header: "Amount (ZMW)", width: 119, align: "right" },
      ],
      [...expenses.map(([k, v]) => [k, `(${zmw(v, false)})`]), ["Total Expenses", `(${zmw(te, false)})`]],
    );
    doc.moveDown().font("Helvetica-Bold").fontSize(13).fillColor(BLUE).text(`Net Property Income: ${zmw(ti - te)}`);
  });
}
