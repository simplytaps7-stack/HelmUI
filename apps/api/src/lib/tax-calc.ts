// Income-tax and advance-tax estimates (Tax Computation / Advance Tax screens). Pure functions.
// Rates: Finance Act 2025, FY 2025-26 (AY 2026-27), resident individual below 60. shortcut: one year's rates and no special-rate income
// (capital gains, lottery); add a year table when the next Finance Act changes them.
export const TAX_YEAR = { fy: "2025-26", ay: "2026-27" };
type Slab = [upto: number, rate: number];
const NEW: Slab[] = [[4e5, 0], [8e5, 5], [12e5, 10], [16e5, 15], [20e5, 20], [24e5, 25], [Infinity, 30]];
const OLD: Slab[] = [[2.5e5, 0], [5e5, 5], [10e5, 20], [Infinity, 30]];
const slabTax = (income: number, slabs: Slab[]) => { let t = 0, from = 0; for (const [to, r] of slabs) { if (income > from) t += ((Math.min(income, to) - from) * r) / 100; from = to; } return t; };

export type Payer = "individual_new" | "individual_old" | "firm" | "company_22" | "company_25" | "company_30";
export type ComputeIn = { payer: Payer; salary?: number; business?: number; other?: number; deductions?: number; tds?: number; advancePaid?: number };
const SURCHARGE: Record<Payer, Slab[]> = {
  individual_new: [[50e5, 0], [1e7, 10], [2e7, 15], [Infinity, 25]],
  individual_old: [[50e5, 0], [1e7, 10], [2e7, 15], [5e7, 25], [Infinity, 37]],
  firm: [[1e7, 0], [Infinity, 12]],
  company_22: [[Infinity, 10]],
  company_25: [[1e7, 0], [1e8, 7], [Infinity, 12]],
  company_30: [[1e7, 0], [1e8, 7], [Infinity, 12]],
};
function base(payer: Payer, income: number) {
  if (payer === "individual_new") {
    const t = slabTax(income, NEW);
    // Section 87A: nil tax up to 12 lakh; just above it, tax is limited to the income over 12 lakh.
    return income <= 12e5 ? { tax: t, rebate: t } : { tax: t, rebate: Math.max(0, t - (income - 12e5)) };
  }
  if (payer === "individual_old") { const t = slabTax(income, OLD); return { tax: t, rebate: income <= 5e5 ? t : 0 }; }
  return { tax: (income * (payer === "company_22" ? 22 : payer === "company_25" ? 25 : 30)) / 100, rebate: 0 };
}
/** Tax + surcharge; marginal relief keeps the increase over a threshold within the income above that threshold. */
function withSurcharge(payer: Payer, income: number): { surcharge: number; relief: number } {
  const b = base(payer, income), after = b.tax - b.rebate, slabs = SURCHARGE[payer];
  const k = slabs.findIndex(([to]) => income <= to), rate = slabs[k][1], full = (after * rate) / 100;
  if (k === 0) return { surcharge: full, relief: 0 };
  const line = slabs[k - 1][0], lb = base(payer, line), atLine = (lb.tax - lb.rebate) * (1 + slabs[k - 1][1] / 100);
  const relief = Math.max(0, after + full - (atLine + (income - line)));
  return { surcharge: Math.max(0, full - relief), relief };
}
const r10 = (n: number) => Math.round(n / 10) * 10;
export function computeTax(i: ComputeIn) {
  const person = i.payer.startsWith("individual"), salary = person ? i.salary ?? 0 : 0;
  const standard = Math.min(salary, i.payer === "individual_new" ? 75_000 : 50_000);
  const deductions = i.payer === "individual_old" || i.payer === "firm" || i.payer === "company_30" || i.payer === "company_25" ? i.deductions ?? 0 : 0;
  const gross = salary - standard + (i.business ?? 0) + (i.other ?? 0);
  const taxable = r10(Math.max(0, gross - deductions));
  const { tax, rebate } = base(i.payer, taxable), { surcharge, relief } = withSurcharge(i.payer, taxable);
  const cess = ((tax - rebate + surcharge) * 4) / 100, total = r10(tax - rebate + surcharge + cess);
  const paid = (i.tds ?? 0) + (i.advancePaid ?? 0);
  return { ...TAX_YEAR, taxable, standardDeduction: standard, deductions, tax: Math.round(tax), rebate: Math.round(rebate), surcharge: Math.round(surcharge), marginalRelief: Math.round(relief), cess: Math.round(cess), total, paid, balance: total - paid,
    notes: [...((i.deductions ?? 0) > 0 && !deductions ? ["The deductions entered are not used: this rate option does not allow most of them."] : []),
      "Estimate at normal rates. Capital gains, other special-rate income, MAT/AMT, loss set-off and interest are not included. A CA confirms the figure before it is used."] };
}

const PARTS: [string, number][] = [["06-15", 15], ["09-15", 45], ["12-15", 75], ["03-15", 100]];
/** Instalments of advance tax on the tax left after TDS; none is due below 10,000. Presumptive (44AD/44ADA) pays once by 15 March. */
export function advanceTax(i: { estimatedTax: number; tds?: number; presumptive?: boolean; paid?: { date: string; amount: number }[] }, today = new Date().toISOString().slice(0, 10)) {
  const net = Math.max(0, i.estimatedTax - (i.tds ?? 0)), applies = net >= 10_000, y = Number(TAX_YEAR.fy.slice(0, 4));
  const rows = !applies ? [] : (i.presumptive ? PARTS.slice(3) : PARTS).map(([md, pct]) => {
    const due = `${md.startsWith("03") ? y + 1 : y}-${md}`, cumulative = Math.round((net * pct) / 100);
    const paidBy = (i.paid ?? []).filter((p) => p.date <= due).reduce((a, p) => a + p.amount, 0), short = Math.max(0, cumulative - paidBy);
    return { due, pct, cumulative, paidBy, short, state: short === 0 ? "covered" : due < today ? "short" : "due" };
  });
  const paid = (i.paid ?? []).reduce((a, p) => a + p.amount, 0);
  return { ...TAX_YEAR, net, applies, instalments: rows, paid, remaining: Math.max(0, net - paid),
    note: applies ? "Interest for short or late instalments is not computed here." : "Tax after TDS is below ₹10,000, so no advance tax is due." };
}

const V = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** GSTIN check character (last of 15). */
export function gstinCheck(g: string) { let s = 0; for (let k = 0; k < 14; k++) { const v = V.indexOf(g[k]) * (k % 2 ? 2 : 1); s += Math.floor(v / 36) + (v % 36); } return V[(36 - (s % 36)) % 36]; }
export function checkIds(b: { pan?: string; gstin?: string; tan?: string }) {
  const up = (x?: string) => (x ?? "").trim().toUpperCase(), pan = up(b.pan), gstin = up(b.gstin), tan = up(b.tan);
  const out: { id: string; value: string; ok: boolean; detail: string }[] = [];
  if (pan) { const ok = /^[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]$/.test(pan); out.push({ id: "PAN", value: pan, ok, detail: ok ? "Format is right" : "Not a valid PAN format" }); }
  if (gstin) {
    const fmt = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin), sum = fmt && gstinCheck(gstin) === gstin[14];
    out.push({ id: "GSTIN", value: gstin, ok: sum, detail: !fmt ? "Not a valid GSTIN format" : sum ? `Format and check digit are right · PAN inside: ${gstin.slice(2, 12)}` : "The check digit does not match — a character is probably mistyped" });
    if (pan && fmt) { const ok = gstin.slice(2, 12) === pan; out.push({ id: "PAN in GSTIN", value: pan, ok, detail: ok ? "GSTIN belongs to this PAN" : "The GSTIN carries a different PAN" }); }
  }
  if (tan) { const ok = /^[A-Z]{4}\d{5}[A-Z]$/.test(tan); out.push({ id: "TAN", value: tan, ok, detail: ok ? "Format is right" : "Not a valid TAN format" }); }
  return { checks: out, note: "Checks the format only. Confirm registration and status on the department's portal." };
}
