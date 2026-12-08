import { Link, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { Menu, X, LogOut, User, Shield, Sparkles, ArrowRight, LayoutDashboard } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/ds";
import { cn } from "@/lib/utils";

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    setIsOpen(false);
    await logout();
    navigate("/");
  };

  const publicLinks = [
    { name: "Home", path: "/" },
    { name: "Jigyasa", path: "/jigyasa" },
    { name: "Drishtikon", path: "/drishtikon" },
  ];

  const workspaceLinks = [
    { name: "Dashboard", path: "/dashboard" },
    { name: "Margadarshak", path: "/margadarshak" },
    { name: "Samarthya", path: "/samarthya" },
    { name: "Unnati", path: "/unnati" },
    { name: "Sahyog", path: "/sahyog" },
  ];

  const navLinks = publicLinks;
  const mobileNavLinks = user ? [...publicLinks, ...workspaceLinks] : publicLinks;

  return (
    <header className="sticky top-0 z-50 border-b border-[#E1E5E2] bg-[#FAF8F3]/95 backdrop-blur-md" data-testid="main-navbar">
      <div className="container-shell flex h-[68px] items-center justify-between gap-4">
        <Link
          to="/"
          className="shrink-0 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7377]"
          data-testid="navbar-logo"
          onClick={() => setIsOpen(false)}
        >
          <BrandMark size="md" />
        </Link>

        {/* Desktop Primary Navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => {
            const isActive = location.pathname === link.path;
            return (
              <Link
                key={link.path}
                to={link.path}
                data-testid={`nav-link-${link.name.toLowerCase()}`}
                className={cn(
                  "relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap",
                  isActive
                    ? "bg-[#DCE9E6] font-semibold text-[#0D7377]"
                    : "text-[#021227]/80 hover:bg-[#DCE9E6]/50 hover:text-[#021227]"
                )}
              >
                {link.name}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-[#0D7377]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          {user ? (
            <>
              {user.is_guest && (
                <span
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3 py-1 text-xs font-semibold text-[#0D7377]"
                  data-testid="navbar-demo-pill"
                  title="Demo Mode Active — session is isolated"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                  <span>Demo Mode</span>
                </span>
              )}
              {user.is_guest && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="border-[#0D7377]/45 bg-white text-[#0D7377] hover:bg-[#DCE9E6]/50"
                  data-testid="btn-demo-save-progress"
                >
                  <Link to="/signup">Save Progress</Link>
                </Button>
              )}
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-[#E1E5E2] bg-white text-[#021227] hover:border-[#0D7377]/45 hover:bg-[#DCE9E6]/40"
                data-testid="btn-dashboard"
              >
                <Link to="/dashboard">
                  <LayoutDashboard className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                  <span>{user.name}</span>
                </Link>
              </Button>
              <Button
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
            </>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                className="text-[#021227] hover:bg-[#DCE9E6]/60 hover:text-[#0D7377]"
                data-testid="btn-signin-nav"
              >
                <Link to="/signin">Sign In</Link>
              </Button>
              <Button
                asChild
                className="bg-[#0D7377] text-white shadow-soft hover:bg-[#0A5C60]"
                data-testid="btn-signup-nav"
              >
                <Link to="/signup">
                  <span>Start Your Journey</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="text-[#667477] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                data-testid="btn-admin-nav"
                aria-label="Administrator Portal"
                title="Admin Access"
              >
                <Link to="/admin-login">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E1E5E2] bg-white text-[#021227] lg:hidden"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
          data-testid="nav-toggle"
        >
          {isOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {isOpen && (
        <div className="border-t border-[#E1E5E2] bg-[#FAF8F3] px-4 py-4 shadow-elevated lg:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {mobileNavLinks.map((link) => {
              const isActive = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    "flex min-h-[44px] items-center rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-[#DCE9E6] font-semibold text-[#0D7377]"
                      : "text-[#021227]/85 hover:bg-[#DCE9E6]/50"
                  )}
                >
                  {link.name}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#E1E5E2] pt-4">
            {user ? (
              <>
                <Button asChild className="w-full justify-start bg-[#0D7377] text-white hover:bg-[#0A5C60]">
                  <Link to="/dashboard" onClick={() => setIsOpen(false)}>
                    <User className="h-4 w-4" aria-hidden="true" />
                    <span>Open Workspace ({user.name})</span>
                  </Link>
                </Button>
                {user.is_guest && (
                  <Button asChild variant="outline" className="w-full justify-start border-[#B7D3CE] bg-[#DCE9E6] text-[#0D7377]">
                    <Link to="/signup" onClick={() => setIsOpen(false)}>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>Save Guest Progress (Sign Up)</span>
                    </Link>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogout}
                  className="w-full justify-start border-[#F0C1BF] text-[#A22C28] hover:bg-[#FCECEB]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Log Out</span>
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="outline" className="w-full border-[#021227] bg-white text-[#021227] hover:bg-[#DCE9E6]/50">
                  <Link to="/signin" onClick={() => setIsOpen(false)}>
                    Sign In / Guest Demo
                  </Link>
                </Button>
                <Button asChild className="w-full bg-[#0D7377] text-white hover:bg-[#0A5C60]">
                  <Link to="/signup" onClick={() => setIsOpen(false)}>
                    Start Your Journey
                  </Link>
                </Button>
                <Button asChild variant="ghost" className="w-full text-[#667477]">
                  <Link to="/admin-login" onClick={() => setIsOpen(false)}>
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    <span>Administrator Portal</span>
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
