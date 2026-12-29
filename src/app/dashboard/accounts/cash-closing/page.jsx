import { requireClinicPage } from "@/lib/tenant/page-guards.js";
import { hasPermission } from "@/lib/permissions.js";
import { getCashDay } from "@/lib/accounts/service.js";
import { canCloseCounter } from "@/lib/accounts/cash.js";
import { addDays, isValidDateString, todayDhaka } from "@/lib/accounts/dates.js";
import { serializeDoc } from "@/lib/serialize.js";
import { formatDateBn } from "@/lib/opd/dates.js";
import SubNav from "@/components/accounts/SubNav.jsx";
import CashClosingPanel from "@/components/accounts/CashClosingPanel.jsx";

export const metadata = { title: "ক্যাশ ক্লোজিং" };

export default async function CashClosingPage({ searchParams }) {
  const { clinicId, role, user } = await requireClinicPage({ permission: "accounts.cashClose" });
  const sp = await searchParams;
  const today = todayDhaka();
  const date = isValidDateString(sp?.date) && sp.date <= today ? sp.date : today;
  const isManager = hasPermission(role, "accounts.manage");
  const showNav = hasPermission(role, "accounts.view");

  const day = await getCashDay(clinicId, date);
  const rows = JSON.parse(
    JSON.stringify(
      day.rows.map((r) => ({
        ...r,
        closing: r.closing ? serializeDoc(r.closing) : null,
        canClose: canCloseCounter({ isManager, userId: user.id, row: r }),
      }))
    )
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">ক্যাশ ক্লোজিং — {formatDateBn(date)}</h1>
      {showNav ? <SubNav current="/dashboard/accounts/cash-closing" /> : null}
      <form method="get" className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1"><span className="font-medium">তারিখ</span>
          <input type="date" name="date" defaultValue={date} max={today} className="rounded-medium border border-default-200 bg-white px-3 py-2" />
        </label>
        <button type="submit" className="rounded-medium bg-default-900 px-4 py-2 text-white">দেখুন</button>
        <a href={`/dashboard/accounts/cash-closing?date=${addDays(date, -1)}`} className="px-2 py-2 text-primary hover:underline">← আগের দিন</a>
      </form>
      {day.locked ? <p className="rounded-medium border border-warning-300 bg-warning-50 p-3 text-sm text-warning-800">এই দিনে ক্লোজিং আছে: ওই দিনের খরচ যোগ/বদল/মোছা লক করা। শুধু অ্যাডমিন কারণসহ খুলতে পারেন।</p> : null}
      <p className="text-xs text-default-500">প্রত্যাশিত নগদ = ওই দিনের নগদ পেমেন্ট − নগদ রিফান্ড (কাউন্টার/গ্রহণকারী অনুযায়ী)। বিকাশ/কার্ড/ব্যাংক এতে ধরা হয় না।</p>
      <CashClosingPanel date={date} rows={rows} canReopen={isManager} />
    </div>
  );
}
