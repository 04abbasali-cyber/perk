"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  overview: <path d="M3 10.5 10 4l7 6.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z" />,
  customers: (
    <>
      <circle cx="8" cy="7" r="3" />
      <path d="M2.5 17c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5M13.5 4.2a3 3 0 0 1 0 5.6M15.5 12.8c1.2.6 2 1.9 2.3 4.2" />
    </>
  ),
  activity: <path d="M2.5 10h3l2.5-6 4 12 2.5-6h3" />,
  settings: (
    <>
      <circle cx="10" cy="10" r="2.5" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
    </>
  ),
  print: (
    <>
      <path d="M5.5 7V3h9v4M5.5 14h-2a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2" />
      <path d="M5.5 11.5h9V17h-9z" />
    </>
  ),
};

const ITEMS = [
  { href: "/dashboard", label: "Overview", icon: "overview" },
  { href: "/dashboard/customers", label: "Customers", icon: "customers" },
  { href: "/dashboard/activity", label: "Activity", icon: "activity" },
  { href: "/dashboard/print", label: "Print", icon: "print" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings" },
];

export function DashNav() {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard" className="grid grid-cols-5 gap-1 px-3 pb-3 lg:flex lg:flex-col lg:overflow-visible lg:px-3 lg:pb-6">
      <p className="hidden px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-cream/45 lg:block">Menu</p>
      {ITEMS.map((it) => {
        const active = it.href === "/dashboard" ? path === "/dashboard" : path.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center justify-center gap-3 whitespace-nowrap rounded-full px-1 py-2.5 text-[12px] font-medium transition-colors min-[380px]:text-[13px] sm:text-sm lg:justify-start lg:rounded-xl lg:px-3 lg:py-2 ${
              active ? "bg-cream text-accent" : "text-cream/75 hover:bg-white/10 hover:text-cream"
            }`}
          >
            <span className={`hidden h-8 w-8 flex-none place-items-center rounded-lg lg:grid ${active ? "bg-accent text-cream" : "bg-white/8 text-cream/80 group-hover:bg-white/12"}`}>
              <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {ICONS[it.icon]}
              </svg>
            </span>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
