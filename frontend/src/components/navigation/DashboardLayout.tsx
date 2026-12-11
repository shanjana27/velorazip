import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";

const customerLinks = [
  { to: "/dashboard", label: "Overview", end: true },
  { to: "/dashboard/profile", label: "My Profile" },
  { to: "/dashboard/saved-hampers", label: "My Saved Hampers" },
  { to: "/dashboard/quotations", label: "My Quotations" },
  { to: "/dashboard/enquiries", label: "My Enquiries" },
  { to: "/dashboard/orders", label: "My Orders" },
  { to: "/dashboard/track-orders", label: "Track Orders" },
  { to: "/dashboard/feedback", label: "My Feedback" },
];

const adminLinks = [
  { to: "/admin", label: "Overview", end: true },
  { to: "/admin/products", label: "Products" },
  { to: "/admin/inventory", label: "Inventory" },
  { to: "/admin/pricing", label: "Suppliers & Pricing" },
  { to: "/admin/customers", label: "Customers" },
  { to: "/admin/quotations", label: "Quotations" },
  { to: "/admin/enquiries", label: "Enquiries" },
  { to: "/admin/orders", label: "Orders" },
  { to: "/admin/tracking", label: "Order Tracking" },
  { to: "/admin/feedback", label: "Feedback" },
  { to: "/admin/profile", label: "Admin Profile" },
  { to: "/admin/audit", label: "Audit Log" },
];

export function DashboardLayout({ kind }: { kind: "customer" | "admin" }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = kind === "admin";
  const links = isAdmin ? adminLinks : customerLinks;

  const signOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="dashboard-shell">
      <header className="dashboard-topbar">
        <Link className="brand" to={isAdmin ? "/admin" : "/dashboard"}>
          <span className="brand__symbol" aria-hidden="true">V</span>
          <span className="brand__wordmark">VELORA</span>
        </Link>
        <div className="dashboard-topbar__right">
          <span className="dashboard-topbar__identity">
            {isAdmin ? "Admin workspace" : user?.name ?? "Your account"}
          </span>
          <Button variant="text" onClick={signOut}>Log out</Button>
        </div>
        <button
          className="dashboard-menu-toggle"
          type="button"
          aria-expanded={mobileNavOpen}
          aria-controls="dashboard-sidebar-nav"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          {mobileNavOpen ? "Close menu" : "Menu"}
        </button>
      </header>
      <div className="dashboard-frame">
        <aside className={`dashboard-sidebar${mobileNavOpen ? " dashboard-sidebar--open" : ""}`}>
          <p className="dashboard-sidebar__eyebrow">{isAdmin ? "Administration" : "Workspace"}</p>
          <nav id="dashboard-sidebar-nav" aria-label={`${kind} dashboard navigation`}>
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                onClick={() => setMobileNavOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
            <button type="button" className="dashboard-sidebar__logout" onClick={signOut}>
              Logout
            </button>
          </nav>
          <div className="dashboard-sidebar__account">
            <span className="avatar" aria-hidden="true">{user?.name?.slice(0, 1).toUpperCase() ?? "V"}</span>
            <span>
              <strong>{user?.name ?? "Velora account"}</strong>
              <small>{user?.email}</small>
            </span>
          </div>
        </aside>
        <main className="dashboard-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
