import Link from "next/link";

const ITEMS = [
  { href: "/dashboard/accounts", label: "সারাংশ" },
  { href: "/dashboard/accounts/expenses", label: "খরচ" },
  { href: "/dashboard/accounts/cash-closing", label: "ক্যাশ ক্লোজিং" },
  { href: "/dashboard/accounts/reports", label: "রিপোর্ট" },
  { href: "/dashboard/accounts/reconciliation", label: "রিকনসিলিয়েশন" },
];

export default function SubNav({ current }) {
  return (
    <nav className="no-print flex flex-wrap gap-2 text-sm" aria-label="হিসাব মেনু">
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
