import Link from "next/link";

const ITEMS = [
  { href: "/dashboard/referral", label: "কমিশন তালিকা" },
  { href: "/dashboard/referral/referrers", label: "রেফারার" },
  { href: "/dashboard/referral/payout", label: "পেআউট" },
  { href: "/dashboard/referral/payouts", label: "পেআউটের ইতিহাস" },
  { href: "/dashboard/referral/statement", label: "স্টেটমেন্ট" },
  { href: "/dashboard/referral/doctor-discounts", label: "ডাক্তার-ভিত্তিক ডিসকাউন্ট" },
];

export default function SubNav({ current }) {
  return (
    <nav className="no-print flex flex-wrap gap-2 text-sm" aria-label="কমিশন মেনু">
      {ITEMS.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={`rounded-medium border px-3 py-1.5 ${current === i.href ? "border-primary bg-primary text-white" : "border-default-300 bg-white hover:border-primary"}`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
