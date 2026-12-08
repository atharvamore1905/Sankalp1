import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Compass,
  BarChart3,
  Brain,
  Target,
  TrendingUp,
  Users,
  UserCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  LogOut,
  Sparkles,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { Button } from "@/components/ui/button";
import { BrandMark } from "./BrandMark";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { name: "Home", path: "/dashboard", icon: LayoutDashboard, group: "workspace" },
  { name: "Jigyasa", path: "/jigyasa", icon: Compass, group: "explore" },
  { name: "Drishtikon", path: "/drishtikon", icon: BarChart3, group: "explore" },
  { name: "Margadarshak", path: "/margadarshak", icon: Brain, group: "develop" },
  { name: "Samarthya", path: "/samarthya", icon: Target, group: "develop" },
  { name: "Unnati", path: "/unnati", icon: TrendingUp, group: "develop" },
  { name: "Sahyog", path: "/sahyog", icon: Users, group: "develop" },
  { name: "Profile & Settings", path: "/profile", icon: UserCircle, group: "account" },
];

function getPageMeta(pathname) {
  if (pathname.startsWith("/jigyasa/college/")) {
    return { section: "Jigyasa", title: "Program & College Details" };
  }
  if (pathname.startsWith("/jigyasa/skill/")) {
    return { section: "Jigyasa", title: "Skill Details" };
  }
  if (pathname.startsWith("/jigyasa/job/")) {
    return { section: "Jigyasa", title: "Role Overview" };
  }
  const match = NAV_ITEMS.find((item) => item.path === pathname);
  if (match) {
    return { section: "Workspace", title: match.name };
  }
  return { section: "Workspace", title: "Overview" };
}

export function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const { section, title } = getPageMeta(location.pathname);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate("/");
  };

  const isActivePath = (path) => {
    if (path === "/jigyasa") {
      return location.pathname === "/jigyasa" || location.pathname.startsWith("/jigyasa/");
    }
    return location.pathname === path;
  };

  const userInitials = (user?.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = (isMobile = false) => {
    const isCollapsed = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col justify-between bg-white text-[#021227]">
        <div>
          {/* Brand Header — Pure White canvas so transparent logo displays natively without a box */}
          <div
            className={cn(
              "flex h-16 items-center border-b border-[#E1E5E2] px-4",
              isCollapsed ? "justify-center px-2" : "justify-between"
            )}
          >
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7377]"
              data-testid="sidebar-logo"
            >
              <BrandMark size={isCollapsed ? "compact" : "md"} />
            </Link>
            {isMobile && (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close sidebar"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#667477] hover:bg-[#DCE9E6]/60 hover:text-[#021227]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Navigation Links — Midnight Navy typography with Primary Teal active selection */}
          <nav aria-label="Workspace navigation" className="space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  data-testid={`nav-link-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                  title={isCollapsed ? item.name : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#0D7377] font-semibold text-white shadow-soft"
                      : "text-[#021227]/85 hover:bg-[#DCE9E6]/65 hover:text-[#021227]",
                    isCollapsed && "justify-center px-2"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0",
                      active ? "text-white" : "text-[#667477] group-hover:text-[#0D7377]"
                    )}
                    aria-hidden="true"
                  />
                  {!isCollapsed && <span className="truncate">{item.name}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Footer */}
        <div className="border-t border-[#E1E5E2] p-3 space-y-1.5">
          {!isCollapsed && (
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#667477] transition-colors hover:bg-[#DCE9E6]/60 hover:text-[#0D7377]"
            >
              <span>Public Overview</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "flex w-full min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#021227]/80 transition-colors hover:bg-[#DCE9E6]/60 hover:text-[#0D7377]",
                isCollapsed && "justify-center px-2"
              )}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  <span>Collapse Sidebar</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            data-testid="sidebar-logout"
            className={cn(
              "flex w-full min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#A22C28] transition-colors hover:bg-[#FCECEB]",
              isCollapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-[100dvh] bg-[#F5F2EA] text-[#021227]" data-testid="app-shell">
      <a href="#workspace-main" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Fixed Sidebar */}
      <aside
        aria-label="Sidebar"
        className={cn(
          "hidden shrink-0 border-r border-[#E1E5E2] bg-white transition-[width] duration-200 lg:block",
          collapsed ? "w-[82px]" : "w-[252px]"
        )}
      >
        <div className="sticky top-0 h-[100dvh] overflow-y-auto sankalp-scroll">
          {renderSidebarContent(false)}
        </div>
      </aside>

      {/* Mobile Drawer Backdrop & Panel */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#010B18]/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-elevated">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E1E5E2] bg-[#FAF8F3]/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              data-testid="mobile-sidebar-toggle"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E1E5E2] bg-white text-[#021227] hover:border-[#0D7377] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                to="/dashboard"
                className="hidden font-medium text-[#667477] hover:text-[#0D7377] sm:inline"
              >
                {section}
              </Link>
              <ChevronRight
                className="hidden h-4 w-4 text-[#667477] sm:inline"
                aria-hidden="true"
              />
              <span className="truncate font-semibold text-[#021227]">{title}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {user?.is_guest && (
              <span
                className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3 py-1 text-xs font-semibold text-[#0D7377] sm:inline-flex"
                data-testid="navbar-demo-pill"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                <span>Demo Mode</span>
              </span>
            )}

            {user?.is_guest && (
              <Button
                asChild
                size="sm"
                className="hidden bg-[#0D7377] text-white hover:bg-[#0A5C60] md:inline-flex"
                data-testid="btn-demo-save-progress"
              >
                <Link to="/signup">Save Progress</Link>
              </Button>
            )}

            <Link
              to="/profile"
              data-testid="topbar-profile-link"
              className="flex items-center gap-2.5 rounded-xl border border-[#E1E5E2] bg-white py-1.5 pl-1.5 pr-3 transition-colors hover:border-[#0D7377]/50 hover:bg-[#DCE9E6]/35"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0D7377] text-xs font-bold text-white">
                {userInitials}
              </span>
              <span className="hidden max-w-[140px] truncate text-sm font-medium text-[#021227] sm:inline">
                {user?.name || "Student"}
              </span>
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              data-testid="btn-logout"
              aria-label="Log out"
              title="Log out"
              className="text-[#667477] hover:bg-[#FCECEB] hover:text-[#A22C28]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <main id="workspace-main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1260px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
