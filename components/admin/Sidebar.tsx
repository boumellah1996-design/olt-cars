"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  Car,
  ChevronDown,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Receipt,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { useI18n } from "lib/i18n";
import { useStore } from "lib/store";
import { cn } from "lib/utils";

type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export function Sidebar({ open = false, onClose }: { open?: boolean; onClose?: () => void }) {
  const { t } = useI18n();
  const { logout } = useStore();
  const pathname = usePathname();
  const router = useRouter();

  const primary: NavLink[] = [
    { href: "/admin", label: t.admin.dashboard, icon: LayoutDashboard },
    { href: "/admin/reservations", label: t.admin.reservations, icon: CalendarDays },
    { href: "/admin/rentals", label: t.admin.rentals, icon: ArrowLeftRight },
    { href: "/admin/clients", label: t.admin.clients, icon: Users },
    { href: "/admin/vehicles", label: t.admin.vehicles, icon: Car },
    { href: "/admin/maintenance", label: t.admin.maintenance, icon: Wrench },
    { href: "/admin/payments", label: t.admin.payments, icon: Banknote },
  ];

  const more: NavLink[] = [
    { href: "/admin/planning", label: t.admin.planning, icon: CalendarDays },
    { href: "/admin/documents", label: t.admin.documents, icon: FileText },
    { href: "/admin/incidents", label: t.admin.incidents, icon: AlertTriangle },
    { href: "/admin/gps", label: t.admin.gps, icon: MapPinned },
    { href: "/admin/expenses", label: t.admin.expenses, icon: Receipt },
    { href: "/admin/cash", label: t.admin.cash, icon: Wallet },
    { href: "/admin/visits", label: t.admin.visits, icon: Activity },
  ];

  const moreActive = more.some((item) => pathname === item.href);
  const [moreOpen, setMoreOpen] = useState(moreActive);

  function navItem(item: NavLink) {
    const Icon = item.icon;
    const active = pathname === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onClose}
        className={cn(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
          active ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white",
        )}
      >
        <Icon size={16} />
        {item.label}
      </Link>
    );
  }

  return (
    <aside
      className={cn(
        "fixed inset-y-0 start-0 z-40 h-screen w-[250px] shrink-0 flex-col bg-[#0b0d12] text-white md:sticky md:flex",
        open ? "flex" : "hidden md:flex",
      )}
    >
      <div className="px-5 py-5">
        <Logo inverted compact />
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="mb-2 space-y-1">{primary.map(navItem)}</div>
        <div className="mt-4 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setMoreOpen((value) => !value)}
            className="mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
          >
            {t.admin.more}
            <ChevronDown size={14} className={cn("transition", moreOpen && "rotate-180")} />
          </button>
          {moreOpen ? <div className="space-y-1">{more.map(navItem)}</div> : null}
        </div>
      </nav>
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => {
            logout();
            router.push("/login");
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
        >
          <LogOut size={16} />
          {t.admin.logout}
        </button>
      </div>
    </aside>
  );
}
