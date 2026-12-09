"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { ArrowUpIcon } from "@/components/ui/icons";
import { helpContextFromPath } from "@/features/help-desk/help-catalog";
import { LogoutButton } from "@/features/authentication";
import type { AuthPortalIntent } from "@/features/authentication/types";

export type DashboardNavigationItem = {
  href: string;
  label: string;
  note?: string;
  group?: string;
};

function NavigationIcon({href}: {href:string}) {
  const key = href.split("/").slice(2).join("/");
  const paths: Record<string, ReactNode> = {
    "": <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    "clients": <><circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/></>,
    "clients/new": <><circle cx="9" cy="7" r="3"/><path d="M3 21v-4a6 6 0 0 1 12 0v4m4-14v6m-3-3h6"/></>,
    "clients/archived": <><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8m-10 5h6"/></>,
    "onboarding": <><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m8 13 2 2 5-5m-7 8h8"/></>,
    "workflow": <><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M9 6h9v9M6 9v9h9"/></>,
    "documents": <><path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8m-8 4h8"/></>,
    "templates": <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M10 9v12"/></>,
    "appearance": <><path d="M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-4c-1-1 0-2 2-2h2c5 0 2-12-7-12z"/><circle cx="7" cy="10" r=".7"/><circle cx="11" cy="6" r=".7"/><circle cx="16" cy="8" r=".7"/></>,
    "support": <><path d="M3 12l3-8h12l3 8v8H3zM3 12h5l2 4h4l2-4h5"/></>,
    "knowledge": <><path d="M12 5C8 2 5 3 3 4v15c4-2 6-1 9 1 3-2 5-3 9-1V4c-2-1-5-2-9 1v15"/></>,
    "help": <><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01"/></>,
    "ats": <><path d="M3 3v18h18M7 17v-5m5 5V8m5 9V5"/></>,
    "career-profile": <><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="8" cy="10" r="2"/><path d="M5 16a3 3 0 0 1 6 0m3-6h4m-4 4h4"/></>,
    "account": <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[key] ?? paths.help}</svg>;
}

type DashboardShellProps = {
  children: ReactNode;
  navigation: readonly DashboardNavigationItem[];
  portal: AuthPortalIntent;
  logoSrc?: string;
};

export function DashboardShell({ children, navigation, portal, logoSrc = "/branding/zevantaa-logo-reversed.svg" }: DashboardShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [rail, setRail] = useState(false);
  const [compactNavigation, setCompactNavigation] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<{ from: string; href: string } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const pendingHref = pendingNavigation?.from === pathname ? pendingNavigation.href : null;
  const portalLabel = portal === "admin" ? "Administrator" : "Client";
  const helpTopic = helpContextFromPath(pathname);
  const helpHref = portal === "admin" ? "/admin/help" :
    helpTopic ? `/client/help?topic=${encodeURIComponent(helpTopic)}` : "/client/help";
  const visiblePath = portal === "client" && ["/client/profile", "/client/regional-intake", "/client/resume-input"].includes(pathname)
    ? "/client/career-profile"
    : portal === "client" && pathname === "/client/cover-letters" ? "/client/documents" : pathname;
  const activeItem = navigation
    .filter((item) => visiblePath === item.href || visiblePath.startsWith(`${item.href}/`))
    .sort((first, second) => second.href.length - first.href.length)[0];

  useEffect(() => {
    let scrollFrame = 0;
    function onScroll() {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        setShowScrollTop(window.scrollY > 480);
        scrollFrame = 0;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.cancelAnimationFrame(scrollFrame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 63.99rem)");
    const update = () => {
      setCompactNavigation(media.matches);
      if (!media.matches) setMenuOpen(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!compactNavigation || !menuOpen) return;
    const sidebar = sidebarRef.current;
    const opener = menuToggleRef.current;
    if (!sidebar || !opener) return;
    const safeOpener = opener;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(sidebar.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((element) => !element.hasAttribute("disabled"));
    const focusFrame = window.requestAnimationFrame(() => focusable()[0]?.focus());
    function onMenuKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusable();
      if (!elements.length) {
        event.preventDefault();
        safeOpener.focus();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onMenuKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onMenuKeyDown);
      if (window.matchMedia("(max-width: 63.99rem)").matches) safeOpener.focus();
    };
  }, [compactNavigation, menuOpen]);

  useEffect(() => {
    if (!pendingNavigation) return;
    const timeout = window.setTimeout(() => setPendingNavigation(null), 12_000);
    return () => window.clearTimeout(timeout);
  }, [pendingNavigation]);

  function beginNavigation(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (
      event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || href === pathname
    ) return;
    setPendingNavigation({ from: pathname, href });
  }

  return (
    <div aria-busy={pendingHref ? "true" : undefined} className={`dashboard-shell final-shell${rail ? " final-shell--rail" : ""}`}>
      <a className="skip-link type-button" href="#main-content">
        Skip to main content
      </a>
      {pendingHref ? (
        <div aria-live="polite" className="dashboard-navigation-progress" role="status">
          <span className="sr-only">Loading {navigation.find((item) => item.href === pendingHref)?.label ?? "page"}.</span>
          <span aria-hidden="true" className="dashboard-navigation-progress__bar" />
        </div>
      ) : null}
      <header className="dashboard-masthead">
        <Link className="dashboard-brand" href={`/${portal}`} onClick={(event) => {
          beginNavigation(event, `/${portal}`);
          setMenuOpen(false);
        }}>
          <Image
            alt="Zevantaa Careers Private Limited"
            className="dashboard-brand-logo"
            height={147}
            priority
            src={logoSrc}
            unoptimized
            width={220}
          />
          <span className="type-label dashboard-brand-caption">Resume Builder</span>
        </Link>
        <div className="dashboard-masthead-actions">
          <span className="type-label dashboard-portal-identity">{portalLabel} portal</span>
          <button
            aria-controls="dashboard-sidebar"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            className="dashboard-menu-toggle type-button"
            onClick={() => setMenuOpen((open) => !open)}
            ref={menuToggleRef}
            type="button"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
          <div className="dashboard-account-actions"><LogoutButton portal={portal} /></div>
        </div>
      </header>
      <aside aria-hidden={compactNavigation && !menuOpen ? true : undefined}
        className={`dashboard-sidebar${menuOpen ? " dashboard-sidebar--open" : ""}`}
        id="dashboard-sidebar" inert={compactNavigation && !menuOpen ? true : undefined} ref={sidebarRef}>
        <div className="dashboard-sidebar-group">
          <nav aria-label={`${portalLabel} navigation`} className="dashboard-navigation">
            {navigation.map((item, index) => {
              const isActive = item.href === activeItem?.href;
              return (
                <div key={item.href}>
                  {item.group && (index === 0 || navigation[index - 1]?.group !== item.group) ? <div className="dashboard-nav-heading">{item.group}</div> : null}
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className="dashboard-navigation-link"
                  data-pending={pendingHref === item.href ? "true" : undefined}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  prefetch={["/client","/client/documents","/client/career-profile","/admin","/admin/clients"].includes(item.href) ? true : undefined}
                  onClick={(event) => {
                    beginNavigation(event, item.href);
                    setMenuOpen(false);
                  }}
                >
                  <span className="final-nav-icon" aria-hidden="true"><NavigationIcon href={item.href} /></span><span className="final-nav-label">{item.label}</span>
                  {pendingHref === item.href ? <span aria-hidden="true" className="dashboard-navigation-spinner" /> : null}
                  {item.note ? <small>{item.note}</small> : null}
                </Link>
                </div>
              );
            })}
          </nav>
          <button type="button" className="final-rail-toggle" aria-expanded={!rail} onClick={() => setRail(v => !v)}>{rail ? "Expand" : "Collapse sidebar"}</button>
        </div>

      </aside>

      <div className="dashboard-main-column">
        <header className="dashboard-topbar">
          <div className="dashboard-topbar-title">
            <span className="type-label dashboard-topbar-eyebrow">Zevantaa workspace</span>
            <span className="type-button">{activeItem?.label ?? "Overview"}</span>
          </div>
          <div className="dashboard-masthead-actions">
            <Link href={helpHref} className="type-button dashboard-text-link">Help for this page</Link>
            <span className="type-supporting dashboard-topbar-context">Private {portalLabel.toLowerCase()} access</span>
          </div>
        </header>
        <main className="dashboard-content" id="main-content">
          <div className="dashboard-route-frame" key={pathname}>
            {children}
          </div>
        </main>
      </div>
      <button
        aria-label="Scroll to top"
        className={`dashboard-scroll-top${showScrollTop ? " dashboard-scroll-top--visible" : ""}`}
        onClick={() => window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        })}
        tabIndex={showScrollTop ? 0 : -1}
        type="button"
      >
        <ArrowUpIcon className="ui-icon" />
      </button>
    </div>
  );
}
