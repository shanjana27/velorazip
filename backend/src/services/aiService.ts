import axios from "axios";

function getAIClient() {
  const baseURL = (process.env.AI_SERVICE_URL ?? "http://127.0.0.1:8000").trim().replace(/\/+$/, "");
  return axios.create({
    baseURL,
    timeout: 15_000,
  });
}

export async function getRecommendations(payload: unknown) {
  const { data } = await getAIClient().post("/recommend", payload);
  return data;
}

export async function optimiseHamper(payload: unknown) {
  const { data } = await getAIClient().post("/optimise-hamper", payload);
  return data;
}

export async function pushCatalogueToAI(products: Record<string, unknown>[]) {
  const token = process.env.AI_CATALOGUE_SYNC_TOKEN?.trim();
  if (!token) throw new Error("AI catalogue synchronisation is not configured (missing AI_CATALOGUE_SYNC_TOKEN).");
  const { data } = await getAIClient().put(
    "/internal/catalogue",
    { products },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return data;
}
