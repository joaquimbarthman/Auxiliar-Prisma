import { fetchWithTimeout } from "../services/http.js";

export function createVisitorStore({ url, serviceRoleKey, table }) {
  const enabled = Boolean(url && serviceRoleKey);
  async function supabaseRequest(endpoint, options = {}) {
    if (!enabled) {
      throw new Error("Supabase não configurado");
    }
    const response = await fetchWithTimeout(
      `${url}/rest/v1/${endpoint}`,
      {
        ...options,
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      },
    );
    if (!response.ok) {
      const details = await response.text();
      throw new Error(
        `Supabase respondeu com status ${response.status}: ${details}`,
      );
    }
    if (response.status === 204 || options.method === "HEAD") {
      return {
        data: null,
        response,
      };
    }
    return {
      data: await response.json(),
      response,
    };
  }

  async function getSupabaseVisitorCount() {
    const { response } = await supabaseRequest(
      `${encodeURIComponent(table)}?select=visitor_uid`,
      {
        method: "HEAD",
        headers: {
          Prefer: "count=exact",
        },
      },
    );
    const contentRange = response.headers.get("content-range") || "*/0";
    const total = Number(
      contentRange.substring(contentRange.lastIndexOf("/") + 1),
    );
    return Number.isFinite(total) ? total : 0;
  }

  async function registerSupabaseVisitor(uidUnico) {
    const { data } = await supabaseRequest(
      `${encodeURIComponent(table)}?on_conflict=visitor_uid`,
      {
        method: "POST",
        headers: {
          Prefer: "resolution=ignore-duplicates,return=representation",
        },
        body: JSON.stringify({
          visitor_uid: uidUnico,
        }),
      },
    );

    return Array.isArray(data) && data.length > 0;
  }

  return { enabled, getSupabaseVisitorCount, registerSupabaseVisitor };
}
