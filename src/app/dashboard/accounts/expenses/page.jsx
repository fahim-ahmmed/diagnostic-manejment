import Link from "next/link";
import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { getAccountsSettings, listExpenses } from "@/lib/accounts/service.js";
import { isValidDateString, todayDhaka } from "@/lib/accounts/dates.js";
import { METHOD_LABELS } from "@/lib/accounts/categories.js";
import { formatBDT, toBnDigits } from "@/lib/money.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/accounts/SubNav.jsx";
import ExpenseManager from "@/components/accounts/ExpenseManager.jsx";
import { DeleteExpenseButton } from "@/components/accounts/RowActions.jsx";

export const metadata = { title: "খরচ" };
const input = "rounded-medium border border-default-200 bg-white px-3 py-2 outline-none focus:border-primary";

export default async function ExpensesPage({ searchParams }) {
  const { clinicId, role } = await requireClinicPage({ permission: "accounts.view" });
  const canManage = hasPermission(role, "accounts.manage");
  const sp = await searchParams;
  const from = isValidDateString(sp?.from) ? sp.from : "";
  const to = isValidDateString(sp?.to) ? sp.to : "";
  const category = (sp?.category || "").slice(0, 40);
  const page = Math.max(1, Number(sp?.page) || 1);

  const [settings, list] = await Promise.all([getAccountsSettings(clinicId), listExpenses(clinicId, { from, to, category }, page)]);
  const qs = (p) => new URLSearchParams(Object.fromEntries(Object.entries({ from, to, category, page: String(p) }).filter(([, v]) => v))).toString();
  const csvQs = new URLSearchParams(Object.fromEntries(Object.entries({ from, to, category, format: "csv" }).filter(([, v]) => v))).toString();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">খরচ</h1>
        <a href={`/api/v1/expenses?${csvQs}`} className="rounded-medium border border-default-300 px-3 py-2 text-sm hover:border-primary">CSV এক্সপোর্ট</a>
      </div>
      <SubNav current="/dashboard/accounts/expenses" />
      <ExpenseManager categories={settings.expenseCategories} today={todayDhaka()} canManage={canManage} />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-medium border border-default-200 bg-white p-4 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">থেকে</span><input type="date" name="from" defaultValue={from} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-medium">পর্যন্ত</span><input type="date" name="to" defaultValue={to} className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-medium">ক্যাটাগরি</span>
          <select name="category" defaultValue={category} className={input}>
            <option value="">সব</option>
            {settings.expenseCategories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">ফিল্টার</button>
        {from || to || category ? <Link href="/dashboard/accounts/expenses" className="px-2 py-2 text-default-600 hover:text-primary">রিসেট</Link> : null}
      </form>
      <p className="text-sm text-default-600">মোট {toBnDigits(list.total)}টি · যোগফল <b>{formatBDT(list.sum)}</b></p>

      {list.items.length === 0 ? (
        <p className="rounded-medium border border-dashed border-default-300 bg-white p-8 text-center text-default-500">কোনো খরচ নেই।</p>
      ) : (
        <div className="overflow-x-auto rounded-medium border border-default-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-default-200 bg-default-50 text-default-600">
              <tr>{["তারিখ", "ক্যাটাগরি", "টাকা", "পদ্ধতি", "নোট", "এন্ট্রি"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}{canManage ? <th className="px-4 py-3" /> : null}</tr>
            </thead>
            <tbody>
              {list.items.map((e) => (
                <tr key={String(e._id)} className="border-b border-default-100 last:border-0">
                  <td className="px-4 py-3">{formatDateBn(e.date)}</td>
                  <td className="px-4 py-3">{e.category}</td>
                  <td className="px-4 py-3 font-medium">{formatBDT(e.amount)}</td>
                  <td className="px-4 py-3">{METHOD_LABELS[e.method] ?? e.method}</td>
                  <td className="px-4 py-3">{e.note || "-"}</td>
                  <td className="px-4 py-3 text-xs">{e.createdByName}</td>
                  {canManage ? <td className="px-4 py-3 text-right"><DeleteExpenseButton id={String(e._id)} /></td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={`/dashboard/accounts/expenses?${qs(page - 1)}`} className="text-primary hover:underline">← আগের পাতা</Link> : <span />}
          <span className="text-default-500">পাতা {toBnDigits(page)} / {toBnDigits(list.pages)}</span>
          {page < list.pages ? <Link href={`/dashboard/accounts/expenses?${qs(page + 1)}`} className="text-primary hover:underline">পরের পাতা →</Link> : <span />}
        </div>
      ) : null}
    </div>
  );
}
