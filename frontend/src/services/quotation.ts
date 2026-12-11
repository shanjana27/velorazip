import { quotationApi } from "@/services/api";
import type { CompanyQuotationDetails } from "@/types";

export const currentQuotationIdKey = "velora-current-quotation-id";
export const quotationDetailsStorageKey = "velora-quotation-details";

export function readQuotationDetails(): Partial<CompanyQuotationDetails> {
  try {
    const raw = window.sessionStorage.getItem(quotationDetailsStorageKey);
    if (!raw) return {};
    const value = JSON.parse(raw) as Partial<CompanyQuotationDetails>;
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

export function writeQuotationDetails(value: CompanyQuotationDetails) {
  window.sessionStorage.setItem(quotationDetailsStorageKey, JSON.stringify(value));
}

export async function downloadQuotationPdf(id: string, reference: string) {
  const file = await quotationApi.download(id);
  const url = window.URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${reference}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
