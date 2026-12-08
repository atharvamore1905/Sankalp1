import { Link } from "react-router-dom";
import { Mail, Shield, ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/ds";

const Footer = () => {
  const currentYear = 2025;

  const quickLinks = [
    { name: "Home", path: "/" },
    { name: "Jigyasa", path: "/jigyasa" },
    { name: "Drishtikon", path: "/drishtikon" },
    { name: "Sign In", path: "/signin" },
    { name: "Sign Up", path: "/signup" },
  ];

  const modules = [
    { name: "Jigyasa — Discovery", path: "/jigyasa" },
    { name: "Drishtikon — Market Insights", path: "/drishtikon" },
    { name: "Margadarshak — AI Guidance", path: "/margadarshak" },
    { name: "Samarthya — Skill Mapping", path: "/samarthya" },
    { name: "Unnati — Progress Tracker", path: "/unnati" },
    { name: "Sahyog — Community", path: "/sahyog" },
  ];

  return (
    <footer className="mt-auto border-t border-[#E1E5E2] bg-[#FAF8F3] text-[#021227]" data-testid="footer">
      <div className="container-shell py-12 lg:py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column (transparent logo directly on light ivory surface, no duplicate label) */}
          <div className="space-y-4 lg:col-span-4">
            <Link to="/" className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7377]">
              <BrandMark size="lg" />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-[#667477]">
              A structured career development ecosystem helping students and professionals discover opportunities, map skills, and execute personalized growth roadmaps.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold text-[#0D7377]">
              <span>Discover</span>
              <span aria-hidden="true">→</span>
              <span>Understand</span>
              <span aria-hidden="true">→</span>
              <span>Plan</span>
              <span aria-hidden="true">→</span>
              <span>Develop</span>
              <span aria-hidden="true">→</span>
              <span>Track</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="lg:col-span-3">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {quickLinks.map((link) => (
                <li key={link.path}>
                  <Link
                    to={link.path}
                    data-testid={`footer-link-${link.name.toLowerCase().replace(" ", "-")}`}
                    className="inline-flex items-center gap-1 font-medium text-[#021227]/85 transition-colors hover:text-[#0D7377]"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  to="/admin-login"
                  data-testid="footer-link-admin"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0D7377] transition-colors hover:text-[#0A5C60]"
                >
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Admin Access</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Ecosystem Modules */}
          <div className="lg:col-span-3">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
              Ecosystem Modules
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {modules.map((mod) => (
                <li key={mod.path}>
                  <Link
                    to={mod.path}
                    className="inline-flex items-center gap-1 font-medium text-[#021227]/85 transition-colors hover:text-[#0D7377]"
                  >
                    <span>{mod.name}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#0D7377]/70" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
              Support
            </h3>
            <div className="mt-4 space-y-3 text-sm text-[#021227]">
              <a
                href="mailto:support@sankalp.ai"
                data-testid="contact-email"
                className="inline-flex items-center gap-2 font-medium text-[#021227] transition-colors hover:text-[#0D7377]"
              >
                <Mail className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                <span>support@sankalp.ai</span>
              </a>
              <p className="text-xs leading-relaxed text-[#667477]">
                Explore immediately with Guest Mode or create an account to save milestones.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Grounded Midnight Navy Bottom Bar */}
      <div className="bg-[#021227] text-[#F5F2EA]">
        <div className="container-shell flex flex-col items-start justify-between gap-2 py-4 text-xs sm:flex-row sm:items-center">
          <p data-testid="copyright" className="text-[#CBD6E2]">
            © {currentYear} Atharva More — Sankalp. Licensed under the Apache License 2.0.
          </p>
          <p className="font-medium text-[#DCE9E6]">Built for clarity, direction &amp; career growth</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
