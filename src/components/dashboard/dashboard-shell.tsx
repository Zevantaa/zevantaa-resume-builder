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
                  prefetch={portal === "client" && item.href === "/client/documents"}
                  onClick={(event) => {
                    beginNavigation(event, item.href);
                    setMenuOpen(false);
                  }}
                >
                  <span className="final-nav-icon" aria-hidden="true">{item.label.slice(0,1)}</span><span className="final-nav-label">{item.label}</span>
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
