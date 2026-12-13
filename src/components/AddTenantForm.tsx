import { Field } from "./ui";
import { SubmitButton } from "./SubmitButton";
import { createTenantAction } from "@/lib/actions/manager";

type Unit = { id: string; code: string; sqm: number; monthlyRent: number; serviceCharge: number; propertyName: string };

export function AddTenantForm({ units, back }: { units: Unit[]; back: string }) {
  const today = new Date();
  const end = new Date(today.getFullYear() + 3, today.getMonth(), today.getDate() - 1);
  return (
    <form action={createTenantAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="back" value={back} />
      <h4 className="text-sm font-bold text-brand md:col-span-2">Business & contact</h4>
      <Field label="Business name *"><input name="businessName" required className="input" /></Field>
      <Field label="Business type"><input name="businessType" placeholder="e.g. Electronics & Appliances" className="input" /></Field>
      <Field label="Contact person"><input name="contactPerson" className="input" /></Field>
      <Field label="Email (login) *"><input name="email" type="email" required className="input" /></Field>
      <Field label="Primary phone"><input name="primaryPhone" className="input" /></Field>
      <Field label="Alternative phone"><input name="altPhone" className="input" /></Field>
      <Field label="Initial password" hint="Leave blank to generate one. Login details are emailed to the tenant."><input name="password" type="text" minLength={8} className="input" /></Field>

      <h4 className="mt-2 text-sm font-bold text-brand md:col-span-2">Lease (optional – can be added later)</h4>
      <Field label="Shop / unit">
        <select name="unitId" className="input" defaultValue="">
          <option value="">— No lease yet —</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.propertyName} · Shop {u.code} · {u.sqm} m² · ZMW {u.monthlyRent.toLocaleString()} + {u.serviceCharge.toLocaleString()}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Lease document (PDF)"><input name="document" type="file" accept=".pdf,image/*" className="input py-1.5" /></Field>
      <Field label="Start date"><input name="startDate" type="date" defaultValue={today.toISOString().slice(0, 10)} className="input" /></Field>
      <Field label="End date"><input name="endDate" type="date" defaultValue={end.toISOString().slice(0, 10)} className="input" /></Field>
      <Field label="Monthly rent (ZMW)" hint="Blank = unit list rent"><input name="monthlyRent" type="number" step="0.01" min="0" className="input" /></Field>
      <Field label="Service charge (ZMW)" hint="Blank = unit default"><input name="serviceCharge" type="number" step="0.01" min="0" className="input" /></Field>
      <div className="md:col-span-2"><SubmitButton>Create Tenant</SubmitButton></div>
    </form>
  );
}
