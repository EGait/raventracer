"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { HOME_TABS, type HomeTab, toHomeTab } from "@/lib/homeTabs";

const BASE = "whitespace-nowrap border-b-2 py-1 hover:text-foreground";

function Links({ active }: { active: HomeTab | null }) {
  return (
    <>
      {HOME_TABS.map((t) => {
        const on = t.id === active;
        return (
          <Link
            key={t.id}
            href={`/?tab=${t.id}`}
            aria-current={on ? "page" : undefined}
            className={`${BASE} ${on ? "border-accent font-semibold text-foreground" : "border-transparent"}`}
          >
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </Link>
        );
      })}
    </>
  );
}

/** Which tab is active: the home page's ?tab=, or the section a results page belongs to. */
function ActiveLinks() {
  const pathname = usePathname();
  const params = useSearchParams();
  let active: HomeTab | null = null;
  if (pathname === "/") active = toHomeTab(params.get("tab"));
  else if (pathname.startsWith("/money/")) active = "money";
  else if (pathname.startsWith("/trace/")) active = "trace";
  return <Links active={active} />;
}

export function NavTabs() {
  return (
    <Suspense fallback={<Links active={null} />}>
      <ActiveLinks />
    </Suspense>
  );
}
