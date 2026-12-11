import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { CreationLayout } from "@/components/layout/CreationLayout";
import { DashboardLayout } from "@/components/navigation/DashboardLayout";
import { RequireRole } from "@/components/navigation/RouteGuard";
import { PublicLayout } from "@/components/navigation/PublicNavigation";
import { AuthPage } from "@/pages/AuthPage";
import { AboutPage } from "@/pages/AboutPage";
import { ContactPage } from "@/pages/ContactPage";
import { ExplorePage } from "@/pages/ExplorePage";
import { FaqPage } from "@/pages/FaqPage";
import { HomePage } from "@/pages/HomePage";
import { HowItWorksPage } from "@/pages/HowItWorksPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
import { RecommendationsPage } from "@/pages/RecommendationsPage";
import { RequirementsPage } from "@/pages/RequirementsPage";
import { DesignerPage } from "@/pages/DesignerPage";
import { PersonalisationPage } from "@/pages/PersonalisationPage";
import { SavedHampersPage } from "@/pages/SavedHampersPage";
import { FinalPreviewPage } from "@/pages/FinalPreviewPage";
import { QuotationPage } from "@/pages/QuotationPage";
import { EnquiryPage } from "@/pages/EnquiryPage";
import { CustomerQuotesPage } from "@/pages/CustomerQuotesPage";
import { CustomerDashboardPage } from "@/pages/CustomerDashboardPage";
import { CustomerProfilePage } from "@/pages/CustomerProfilePage";
import { CustomerEnquiriesPage, CustomerEnquiryDetailsPage } from "@/pages/CustomerEnquiriesPage";
import {
  CustomerOrderTrackingListPage,
  CustomerOrderTrackingPage,
  CustomerOrdersPage,
} from "@/pages/CustomerOrdersPage";
import { CustomerFeedbackPage } from "@/pages/CustomerFeedbackPage";
import { SustainabilityPage } from "@/pages/SustainabilityPage";
import { SuppliersPage } from "@/pages/SuppliersPage";
import { LoadingSkeleton } from "@/components/ui/States";

const AdminDashboardPage = lazy(() => import("@/pages/AdminDashboardPage").then((module) => ({ default: module.AdminDashboardPage })));
const AdminProductsPage = lazy(() => import("@/pages/AdminProductsPage").then((module) => ({ default: module.AdminProductsPage })));
const AdminInventoryPage = lazy(() => import("@/pages/AdminInventoryPage").then((module) => ({ default: module.AdminInventoryPage })));
const AdminPricingPage = lazy(() => import("@/pages/AdminPricingPage").then((module) => ({ default: module.AdminPricingPage })));
const AdminCustomersPage = lazy(() => import("@/pages/AdminCustomersPage").then((module) => ({ default: module.AdminCustomersPage })));
const AdminQuotationsPage = lazy(() => import("@/pages/AdminQuotationsPage").then((module) => ({ default: module.AdminQuotationsPage })));
const AdminEnquiriesPage = lazy(() => import("@/pages/AdminEnquiriesPage").then((module) => ({ default: module.AdminEnquiriesPage })));
const AdminOrdersPage = lazy(() => import("@/pages/AdminOrdersPage").then((module) => ({ default: module.AdminOrdersPage })));
const AdminFeedbackPage = lazy(() => import("@/pages/AdminFeedbackPage").then((module) => ({ default: module.AdminFeedbackPage })));
const AdminProfilePage = lazy(() => import("@/pages/AdminProfilePage").then((module) => ({ default: module.AdminProfilePage })));
const AdminAuditPage = lazy(() => import("@/pages/AdminAuditPage").then((module) => ({ default: module.AdminAuditPage })));

const creationPages = [
  { path: "requirements", title: "Share your gifting requirements", step: 1 },
  { path: "recommendations", title: "Your recommendations", step: 2 },
  { path: "designer", title: "Hamper Designer", step: 3 },
  { path: "personalisation", title: "Add a personal touch", step: 4 },
  { path: "preview", title: "Final Preview", step: 5 },
  { path: "quotation", title: "Your Quotation", step: 6 },
  { path: "enquiry", title: "Submit an Enquiry", step: 7 },
];

const customerPages = [
  { path: "profile", title: "My Profile" },
  { path: "saved-hampers", title: "My Saved Hampers" },
  { path: "quotations", title: "My Quotations" },
  { path: "enquiries", title: "My Enquiries" },
  { path: "orders", title: "My Orders" },
  { path: "track-orders", title: "Track Orders" },
  { path: "feedback", title: "My Feedback" },
];

const adminPages = [
  { path: "products", title: "Products" },
  { path: "inventory", title: "Inventory" },
  { path: "pricing", title: "Suppliers & Pricing" },
  { path: "customers", title: "Customers" },
  { path: "quotations", title: "Quotations" },
  { path: "enquiries", title: "Enquiries" },
  { path: "orders", title: "Orders" },
  { path: "tracking", title: "Order Tracking" },
  { path: "feedback", title: "Feedback" },
  { path: "profile", title: "Admin Profile" },
  { path: "audit", title: "Audit Log" },
];

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/sustainability" element={<SustainabilityPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route element={<CreationLayout />}>
            {creationPages.map((page) => (
              <Route
                key={page.path}
                path={`/create/${page.path}`}
                element={
                  page.path === "requirements" ? (
                    <RequirementsPage />
                  ) : page.path === "recommendations" ? (
                    <RecommendationsPage />
                  ) : page.path === "designer" ? (
                    <DesignerPage />
                  ) : page.path === "personalisation" ? (
                    <PersonalisationPage />
                  ) : page.path === "preview" ? (
                    <FinalPreviewPage />
                  ) : page.path === "quotation" ? (
                    <QuotationPage />
                  ) : page.path === "enquiry" ? (
                    <EnquiryPage />
                  ) : (
                    <PlaceholderPage
                      eyebrow={`Gifting journey · Step ${page.step} of 7`}
                      title={page.title}
                      description="This step's gifting functionality will be developed in a later stage."
                    />
                  )
                }
              />
            ))}
          </Route>
        </Route>

        <Route element={<RequireRole role="customer" />}>
          <Route path="/dashboard" element={<DashboardLayout kind="customer" />}>
            <Route
              index
              element={<CustomerDashboardPage />}
            />
            {customerPages.map((page) => (
              <Route
                key={page.path}
                path={page.path}
                element={
                  page.path === "profile" ? (
                    <CustomerProfilePage />
                  ) : page.path === "saved-hampers" ? (
                    <SavedHampersPage />
                  ) : page.path === "quotations" ? (
                    <CustomerQuotesPage />
                  ) : page.path === "enquiries" ? (
                    <CustomerEnquiriesPage />
                  ) : page.path === "orders" ? (
                    <CustomerOrdersPage />
                  ) : page.path === "track-orders" ? (
                    <CustomerOrderTrackingListPage />
                  ) : page.path === "feedback" ? (
                    <CustomerFeedbackPage />
                  ) : (
                    <PlaceholderPage title={page.title} description="This customer workspace is not available." />
                  )
                }
              />
            ))}
            <Route path="designs" element={<Navigate to="/dashboard/saved-hampers" replace />} />
            <Route path="enquiries/:id" element={<CustomerEnquiryDetailsPage />} />
            <Route path="track-orders/:id" element={<CustomerOrderTrackingPage />} />
          </Route>
        </Route>

        <Route element={<RequireRole role="admin" />}>
          <Route path="/admin" element={<DashboardLayout kind="admin" />}>
            <Route
              index
              element={<Suspense fallback={<main className="route-loading"><LoadingSkeleton lines={4} /></main>}><AdminDashboardPage /></Suspense>}
            />
            {adminPages.map((page) => (
              <Route
                key={page.path}
                path={page.path}
                element={
                  <Suspense fallback={<main className="route-loading"><LoadingSkeleton lines={4} /></main>}>
                  {page.path === "products" ? <AdminProductsPage />
                    : page.path === "inventory" ? <AdminInventoryPage />
                    : page.path === "pricing" ? <AdminPricingPage />
                    : page.path === "customers" ? <AdminCustomersPage />
                    : page.path === "quotations" ? <AdminQuotationsPage />
                    : page.path === "enquiries" ? <AdminEnquiriesPage />
                    : page.path === "orders" || page.path === "tracking" ? <AdminOrdersPage />
                    : page.path === "feedback" ? <AdminFeedbackPage />
                    : page.path === "profile" ? <AdminProfilePage />
                    : page.path === "audit" ? <AdminAuditPage />
                    : <PlaceholderPage title={page.title} description="This administrator workspace is not available." />}
                  </Suspense>
                }
              />
            ))}
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
