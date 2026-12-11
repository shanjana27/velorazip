import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

const dropdowns = {
  explore: [
    { to: "/explore", label: "Explore all gifts" },
    { to: "/sustainability", label: "Sustainability" },
    { to: "/suppliers", label: "Our suppliers" },
  ],
  about: [
    { to: "/how-it-works", label: "How it works" },
    { to: "/about", label: "About Velora" },
    { to: "/faq", label: "Frequently asked questions" },
    { to: "/contact", label: "Contact" },
  ],
};

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Velora home">
      <span className="brand__symbol" aria-hidden="true">V</span>
      <span className="brand__wordmark">VELORA</span>
    </Link>
  );
}

function Dropdown({
  label,
  name,
  items,
  open,
  onToggle,
  onNavigate,
}: {
  label: string;
  name: keyof typeof dropdowns;
  items: Array<{ to: string; label: string }>;
  open: boolean;
  onToggle: (name: keyof typeof dropdowns) => void;
  onNavigate: () => void;
}) {
  return (
    <div className={`nav-dropdown${open ? " nav-dropdown--open" : ""}`}>
      <button
        className="nav-dropdown__trigger"
        type="button"
        aria-expanded={open}
        aria-controls={`nav-menu-${name}`}
        onClick={() => onToggle(name)}
      >
        {label}<span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="nav-dropdown__menu" id={`nav-menu-${name}`}>
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} onClick={onNavigate}>
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

export function PublicNavigation() {
  const [activeDropdown, setActiveDropdown] = useState<keyof typeof dropdowns | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { status, user } = useAuth();

  useEffect(() => {
    setActiveDropdown(null);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveDropdown(null);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  const closeMenus = () => {
    setActiveDropdown(null);
    setMobileOpen(false);
  };
  const toggleDropdown = (name: keyof typeof dropdowns) => {
    setActiveDropdown((current) => current === name ? null : name);
  };

  return (
    <header className="public-header">
      <div className="public-header__inner">
        <Brand />
        <button
          className="mobile-menu-toggle"
          type="button"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          aria-controls="primary-navigation"
          onClick={() => setMobileOpen((open) => !open)}
        >
          <span /><span /><span />
        </button>
        <nav
          id="primary-navigation"
          className={`primary-navigation${mobileOpen ? " primary-navigation--open" : ""}`}
          aria-label="Primary navigation"
        >
          <NavLink to="/" end onClick={closeMenus}>Home</NavLink>
          <Dropdown
            label="Explore Gifts"
            name="explore"
            items={dropdowns.explore}
            open={activeDropdown === "explore"}
            onToggle={toggleDropdown}
            onNavigate={closeMenus}
          />
          <NavLink to="/how-it-works" onClick={closeMenus}>How It Works</NavLink>
          <Dropdown
            label="About"
            name="about"
            items={dropdowns.about}
            open={activeDropdown === "about"}
            onToggle={toggleDropdown}
            onNavigate={closeMenus}
          />
          {status === "authenticated" && user ? (
            <NavLink to={user.role === "admin" ? "/admin" : "/dashboard"} onClick={closeMenus}>
              Account
            </NavLink>
          ) : (
            <NavLink to="/login" onClick={closeMenus}>Account / Login</NavLink>
          )}
          <Link className="button button--primary primary-navigation__cta" to="/create/requirements" onClick={closeMenus}>
            Start Creating
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function PublicLayout() {
  return (
    <div className="site-shell">
      <PublicNavigation />
      <main id="main-content" className="site-main"><Outlet /></main>
      <footer className="site-footer">
        <div className="site-footer__inner">
          <div className="site-footer__top">
            <div className="site-footer__brand">
              <Link className="brand brand--footer" to="/">
                <span className="brand__symbol" aria-hidden="true">V</span>
                <span className="brand__wordmark">VELORA</span>
              </Link>
              <p>Thoughtful Gifts. Beautifully Curated.</p>
            </div>
            <nav className="site-footer__links" aria-label="Footer navigation">
              <Link to="/">Home</Link>
              <Link to="/explore">Explore Gifts</Link>
              <Link to="/how-it-works">How It Works</Link>
              <Link to="/about">About</Link>
              <Link to="/sustainability">Sustainability</Link>
              <Link to="/suppliers">Suppliers</Link>
              <Link to="/faq">FAQ</Link>
              <Link to="/contact">Contact</Link>
              <Link to="/login">Account / Login</Link>
            </nav>
          </div>
          <div className="site-footer__bottom">
            <span>© {new Date().getFullYear()} Velora</span>
            <span>Catalogue information and listed pricing should be confirmed before ordering.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
