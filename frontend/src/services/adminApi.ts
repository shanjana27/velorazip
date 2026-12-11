import { api } from "./api";
import type {
  AdminAuditEvent,
  AdminCommercialRule,
  AdminCustomer,
  AdminEnquiry,
  AdminFeedback,
  AdminOrder,
  AdminOverview,
  AdminPagination,
  AdminProduct,
  AdminQuotation,
  AdminSupplier,
  AdminSupplierPricing,
} from "@/types/admin";
import type { User } from "@/types";

type ListResult<T> = { items: T[]; pagination: AdminPagination };

export const adminApi = {
  overview: (): Promise<AdminOverview> => api.get("/admin/overview").then((response) => response.data),
  profile: (): Promise<User> => api.get("/admin/profile").then((response) => response.data),
  updateProfile: (data: Partial<Pick<User, "name" | "company_name" | "phone" | "company_address" | "delivery_address">>): Promise<User> =>
    api.patch("/admin/profile", data).then((response) => response.data),

  products: (params: Record<string, string | number | boolean> = {}): Promise<ListResult<AdminProduct>> =>
    api.get("/admin/products", { params }).then((response) => ({
      items: response.data.products,
      pagination: response.data.pagination,
    })),
  importCatalogue: (): Promise<{ imported: number; source_count: number; message: string }> =>
    api.post("/admin/products/import-catalogue").then((response) => response.data),
  createProduct: (data: Record<string, unknown>): Promise<AdminProduct> =>
    api.post("/admin/products", data).then((response) => response.data.product),
  updateProduct: (id: string, data: Record<string, unknown>): Promise<AdminProduct> =>
    api.patch(`/admin/products/${encodeURIComponent(id)}`, data).then((response) => response.data.product),
  deleteProduct: (id: string): Promise<void> =>
    api.delete(`/admin/products/${encodeURIComponent(id)}`).then(() => undefined),

  inventory: (params: Record<string, string | number> = {}): Promise<ListResult<AdminProduct>> =>
    api.get("/admin/inventory", { params }).then((response) => ({
      items: response.data.products,
      pagination: response.data.pagination,
    })),
  updateInventory: (id: string, data: { mode: "set" | "adjust"; quantity: number; reason: string; low_stock_threshold?: number | null }): Promise<AdminProduct> =>
    api.patch(`/admin/products/${encodeURIComponent(id)}/inventory`, data).then((response) => response.data.product),
  inventoryAdjustments: (params: Record<string, string | number> = {}) =>
    api.get("/admin/inventory/adjustments", { params }).then((response) => response.data),

  suppliers: (): Promise<AdminSupplier[]> =>
    api.get("/admin/suppliers").then((response) => response.data.suppliers),
  createSupplier: (data: Record<string, unknown>): Promise<AdminSupplier> =>
    api.post("/admin/suppliers", data).then((response) => response.data.supplier),
  updateSupplier: (id: string, data: Record<string, unknown>): Promise<AdminSupplier> =>
    api.patch(`/admin/suppliers/${id}`, data).then((response) => response.data.supplier),
  supplierPricing: (params: Record<string, string> = {}): Promise<AdminSupplierPricing[]> =>
    api.get("/admin/supplier-pricing", { params }).then((response) => response.data.pricing),
  createSupplierPricing: (data: Record<string, unknown>): Promise<AdminSupplierPricing> =>
    api.post("/admin/supplier-pricing", data).then((response) => response.data.pricing),
  commercialRules: (): Promise<{ rules: AdminCommercialRule[]; unconfigured_keys: string[] }> =>
    api.get("/admin/pricing/rules").then((response) => response.data),
  updateCommercialRule: (key: string, data: Record<string, unknown>): Promise<AdminCommercialRule> =>
    api.put(`/admin/pricing/rules/${key}`, data).then((response) => response.data.rule),

  customers: (params: Record<string, string | number> = {}): Promise<ListResult<AdminCustomer>> =>
    api.get("/admin/customers", { params }).then((response) => ({
      items: response.data.customers,
      pagination: response.data.pagination,
    })),
  customer: (id: string): Promise<Record<string, unknown>> =>
    api.get(`/admin/customers/${id}`).then((response) => response.data),
  addCustomerNote: (id: string, note: string): Promise<void> =>
    api.post(`/admin/customers/${id}/notes`, { note }).then(() => undefined),

  quotations: (params: Record<string, string | number> = {}): Promise<ListResult<AdminQuotation>> =>
    api.get("/admin/quotations", { params }).then((response) => ({
      items: response.data.quotations,
      pagination: response.data.pagination,
    })),
  quotation: (id: string): Promise<{ quotation: AdminQuotation; notes: Array<Record<string, unknown>> }> =>
    api.get(`/admin/quotations/${id}`).then((response) => response.data),
  updateQuotationStatus: (id: string, status: "under_review" | "declined" | "expired"): Promise<AdminQuotation> =>
    api.patch(`/admin/quotations/${id}/status`, { status }).then((response) => response.data.quotation),
  finalizeQuotation: (id: string, data: Record<string, unknown>): Promise<AdminQuotation> =>
    api.post(`/admin/quotations/${id}/finalize`, data).then((response) => response.data.quotation),

  enquiries: (params: Record<string, string | number> = {}): Promise<ListResult<AdminEnquiry>> =>
    api.get("/admin/enquiries", { params }).then((response) => ({
      items: response.data.enquiries,
      pagination: response.data.pagination,
    })),
  enquiry: (id: string): Promise<{ enquiry: AdminEnquiry; notes: Array<Record<string, unknown>> }> =>
    api.get(`/admin/enquiries/${id}`).then((response) => response.data),
  updateEnquiry: (id: string, data: Record<string, unknown>): Promise<AdminEnquiry> =>
    api.patch(`/admin/enquiries/${id}`, data).then((response) => response.data.enquiry),

  orders: (params: Record<string, string | number> = {}): Promise<ListResult<AdminOrder>> =>
    api.get("/admin/orders", { params }).then((response) => ({
      items: response.data.orders,
      pagination: response.data.pagination,
    })),
  order: (id: string): Promise<{ order: AdminOrder; notes: Array<Record<string, unknown>> }> =>
    api.get(`/admin/orders/${id}`).then((response) => response.data),
  createOrder: (quotationId: string): Promise<AdminOrder> =>
    api.post("/admin/orders", { quotation_id: quotationId }).then((response) => response.data.order),
  updateOrder: (id: string, data: Record<string, unknown>): Promise<AdminOrder> =>
    api.patch(`/admin/orders/${id}`, data).then((response) => response.data.order),

  feedback: (params: Record<string, string | number> = {}): Promise<ListResult<AdminFeedback>> =>
    api.get("/admin/feedback", { params }).then((response) => ({
      items: response.data.feedback,
      pagination: response.data.pagination,
    })),
  reviewFeedback: (id: string, data: { review_status: "received" | "reviewed"; admin_response?: string }): Promise<AdminFeedback> =>
    api.patch(`/admin/feedback/${id}`, data).then((response) => response.data.feedback),

  addNote: (entityType: "quotation" | "enquiry" | "order" | "feedback", id: string, note: string): Promise<void> =>
    api.post(`/admin/notes/${entityType}/${id}`, { note }).then(() => undefined),
  audit: (params: Record<string, string | number> = {}): Promise<ListResult<AdminAuditEvent>> =>
    api.get("/admin/audit", { params }).then((response) => ({
      items: response.data.events,
      pagination: response.data.pagination,
    })),
};
