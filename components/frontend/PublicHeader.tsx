"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Menu, Moon, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { LanguageSelector } from "@/components/LanguageSelector";
import { Logo } from "@/components/Logo";
import { useI18n } from "lib/i18n";
import { MAPS_URL } from "lib/site";
import { useTheme } from "lib/theme";
import { cn } from "lib/utils";

export function PublicHeader() {
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const control =
    "flex h-10 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition hover:border-neutral-300 hover:text-neutral-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white";

  const links = [
    { href: "/", label: t.nav.home },
    { href: "/vehicles", label: t.nav.vehicles },
    { href: "/follow", label: t.nav.follow },
    { href: "/about", label: t.nav.about },
    { href: "/contact", label: t.nav.contact },
  ];

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled
          ? "border-neutral-200/80 bg-white/80 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/80"
          : "border-transparent bg-white dark:bg-zinc-950",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" className="flex h-10 shrink-0 items-center">
          <Logo compact />
        </Link>

        <nav className="hidden h-10 items-center gap-0.5 rounded-full bg-neutral-100 p-1 dark:bg-zinc-900 md:flex">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex h-8 items-center rounded-full px-4 text-sm font-medium transition",
                  active
                    ? "bg-neutral-950 text-white shadow-sm dark:bg-white dark:text-zinc-950"
                    : "text-neutral-600 hover:text-neutral-950 dark:text-zinc-400 dark:hover:text-white",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className={cn(control, "w-10")}
            aria-label={theme === "light" ? t.theme.dark : t.theme.light}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <LanguageSelector />
          <a
            href={MAPS_URL}
            target="_blank"
            rel="noreferrer"
            className={cn(control, "w-10 gap-1.5 text-sm font-medium md:w-auto md:px-4")}
            aria-label={t.nav.location}
            title={t.nav.location}
          >
            <MapPin size={16} />
            <span className="hidden md:inline">{t.nav.location}</span>
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className={cn(control, "w-10 md:hidden")}
            aria-label={t.admin.menu}
          >
            {open ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-zinc-100 px-4 py-3 md:hidden dark:border-zinc-800">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "rounded-xl px-3 py-2 text-sm",
                  pathname === link.href ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-700 dark:text-zinc-200",
                )}
              >
                {link.label}
              </Link>
            ))}
            <a
              href={MAPS_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-zinc-700 dark:text-zinc-200"
            >
              <MapPin size={16} />
              {t.nav.location}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
