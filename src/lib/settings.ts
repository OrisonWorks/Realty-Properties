import { db } from "./db";

export const DEFAULT_SETTINGS = {
  companyName: "Realty Project Sales",
  companyAddress: "Suite 902, Premium House, Independence Avenue, Lusaka",
  companyPhone1: "+260 978 638 816",
  companyPhone2: "+260 969 963 768",
  companyEmail: "info@realtyprojectsales.co.zm",
  zieaNo: "ZIEA 125",
  bankDetails: "Bank: Zanaco · Branch: Cairo Road · Account: Realty Project Sales · A/C No: 0000000000000 · Swift: ZNCOZMLU",
  financialYearStart: "January",
  currency: "ZMW",
  invoiceDueDay: "28", // rent due on this day of the month (clamped to month length)
  reminderDaysBefore: "5",
  complianceAlertDays: "30",
  autoGenerateInvoices: "true",
  sendPaymentReminders: "true",
  complianceExpiryAlerts: "true",
  overdueNotifications: "true",
};

export type Settings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof Settings;

export async function getSettings(): Promise<Settings> {
  const rows = await db.setting.findMany();
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in s) (s as Record<string, string>)[r.key] = r.value;
  return s;
}

export async function saveSettings(values: Partial<Settings>) {
  await db.$transaction(
    Object.entries(values).map(([key, value]) =>
      db.setting.upsert({ where: { key }, create: { key, value: String(value) }, update: { value: String(value) } }),
    ),
  );
}

export const flag = (v: string) => v === "true";
