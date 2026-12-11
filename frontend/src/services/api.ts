import axios from "axios";
import type {
  AuthResponse,
  CompanyQuotationDetails,
  CustomerFeedback,
  EnquiryRecord,
  FeedbackCategory,
  HamperConfig,
  OrderRecord,
  OptimiseHamperRequest,
  OptimiseHamperResponse,
  HamperRequest,
  Product,
  QuotationRecord,
  RecommendResponse,
  SavedHamper,
  User,
} from "@/types";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000/api/v1",
  timeout: 8000,
});

api.interceptors.request.use((config) => {
  const token = window.sessionStorage.getItem("velora-auth-token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const authApi = {
  login: (email: string, password: string): Promise<AuthResponse> =>
    api.post("/auth/login", { email, password }).then((response) => response.data),
  register: (name: string, email: string, password: string): Promise<AuthResponse> =>
    api.post("/auth/register", { name, email, password }).then((response) => response.data),
  me: (): Promise<User> => api.get("/auth/me").then((response) => response.data),
  updateProfile: (profile: Partial<Pick<User, "name" | "company_name" | "phone" | "company_address" | "delivery_address">>): Promise<User> =>
    api.patch("/auth/me", profile).then((response) => response.data),
};

export const catalogueApi = {
  getAll: (signal?: AbortSignal): Promise<Product[]> =>
    api.get("/catalogue", { signal }).then((r) => {
      const products = r.data.products ?? r.data;
      if (!Array.isArray(products)) {
        throw new Error("The catalogue response did not contain a product list.");
      }
      return products;
    }),
  getById: (id: string): Promise<Product> =>
    api.get(`/catalogue/${id}`).then((r) => r.data),
};

export const hamperApi = {
  recommend: (req: HamperRequest): Promise<RecommendResponse> =>
    api.post("/hampers/recommend", req).then((r) => r.data),
  optimise: (req: OptimiseHamperRequest): Promise<OptimiseHamperResponse> =>
    api.post("/hampers/optimise", req).then((r) => r.data),
  save: (config: HamperConfig): Promise<SavedHamper> =>
    api.post("/hampers", config).then((r) => r.data),
  list: (): Promise<SavedHamper[]> =>
    api.get("/hampers").then((r) => r.data.hampers),
  update: (id: string, config: HamperConfig): Promise<SavedHamper> =>
    api.put(`/hampers/${id}`, config).then((r) => r.data),
  delete: (id: string): Promise<void> =>
    api.delete(`/hampers/${id}`).then(() => undefined),
  getById: (id: string): Promise<SavedHamper> =>
    api.get(`/hampers/${id}`).then((r) => r.data),
};

export const quotationApi = {
  generate: (
    hamperId: string,
    companyDetails: CompanyQuotationDetails
  ): Promise<{ quotation: QuotationRecord; download_url: string }> =>
    api.post("/quotations", { hamper_id: hamperId, company_details: companyDetails }).then((r) => r.data),
  list: (): Promise<QuotationRecord[]> =>
    api.get("/quotations").then((r) => r.data.quotations),
  getById: (id: string): Promise<QuotationRecord> =>
    api.get(`/quotations/${id}/details`).then((r) => r.data.quotation),
  accept: (id: string): Promise<{ quotation: QuotationRecord; duplicate: boolean }> =>
    api.post(`/quotations/${id}/accept`, {}).then((r) => r.data),
  download: (id: string): Promise<Blob> =>
    api.get(`/quotations/${id}`, { responseType: "blob" }).then((r) => r.data),
};

export const enquiryApi = {
  submit: (quotationId: string): Promise<{ enquiry: EnquiryRecord; duplicate: boolean }> =>
    api.post("/enquiries", { quotation_id: quotationId }).then((r) => r.data),
  list: (): Promise<EnquiryRecord[]> =>
    api.get("/enquiries").then((r) => r.data.enquiries),
  getById: (id: string): Promise<EnquiryRecord> =>
    api.get(`/enquiries/${id}`).then((r) => r.data.enquiry),
};

export const ordersApi = {
  list: (): Promise<OrderRecord[]> =>
    api.get("/orders").then((response) => response.data.orders),
  getById: (id: string): Promise<OrderRecord> =>
    api.get(`/orders/${id}`).then((response) => response.data),
};

export const feedbackApi = {
  list: (): Promise<CustomerFeedback[]> =>
    api.get("/feedback").then((response) => response.data.feedback),
  getById: (id: string): Promise<CustomerFeedback> =>
    api.get(`/feedback/${id}`).then((response) => response.data.feedback),
  submit: (feedback: { category: FeedbackCategory; rating: number; comments?: string; hamper_id?: string }): Promise<CustomerFeedback> =>
    api.post("/feedback", feedback).then((response) => response.data),
};
