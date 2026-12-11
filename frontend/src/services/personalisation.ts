import type { PersonalisationConfig } from "@/types";

export const personalisationStorageKey = "velora-personalisation";
export const currentHamperIdKey = "velora-current-hamper-id";
export const currentHamperNameKey = "velora-current-hamper-name";

export const defaultPersonalisation: PersonalisationConfig = {
  company_name: "",
  company_logo_data_url: null,
  ribbon_enabled: false,
  ribbon_colour: "champagne",
  ribbon_style: "classic",
  gift_card_template: "ivory",
  gift_card_message: "",
  gift_card_font: "serif",
  gift_card_alignment: "center",
};

export function readPersonalisation(): PersonalisationConfig {
  try {
    const raw = window.sessionStorage.getItem(personalisationStorageKey);
    if (!raw) return defaultPersonalisation;
    const value = JSON.parse(raw) as Partial<PersonalisationConfig>;
    return { ...defaultPersonalisation, ...value };
  } catch {
    return defaultPersonalisation;
  }
}

export function writePersonalisation(value: PersonalisationConfig) {
  window.sessionStorage.setItem(personalisationStorageKey, JSON.stringify(value));
}
