import {
  publicDetailResponse,
  publicListResponse,
  type PublicDetail,
  type PublicList,
} from "./contract";

import {
  publicRoutes,
  type PublicSection,
} from "./routes";

function apiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;

  if (!configured) {
    throw new Error("Public API URL is not configured.");
  }

  const url = new URL(configured);

  const local =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1";

  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && local)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid public API URL.");
  }

  return url.toString().replace(/\/+$/, "");
}

async function publicRequest(path: string): Promise<Response> {
  return fetch(`${apiBase()}/public/${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
}

type ListOptions = {
  page?: number;
  limit?: number;
  search?: string;
};

export async function getPublicList(
  section: PublicSection,
  options: ListOptions = {},
): Promise<PublicList> {
  const query = new URLSearchParams({
    page: String(options.page ?? 1),
    limit: String(options.limit ?? 12),
  });

  if (options.search?.trim()) {
    query.set("search", options.search.trim());
  }

  const endpoint = publicRoutes[section].endpoint;

  const response = await publicRequest(
    `${endpoint}?${query.toString()}`,
  );

  if (!response.ok) {
    throw new Error("Public content is unavailable.");
  }

  const result = publicListResponse.safeParse(
    await response.json(),
  );

  if (!result.success) {
    throw new Error("Invalid public content response.");
  }

  return result.data;
}

export async function getPublicDetail(
  section: PublicSection,
  slug: string,
): Promise<PublicDetail | null> {
  if (
    slug.length > 160 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return null;
  }

  const endpoint = publicRoutes[section].endpoint;

  const response = await publicRequest(
    `${endpoint}/${encodeURIComponent(slug)}`,
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Public content is unavailable.");
  }

  const result = publicDetailResponse.safeParse(
    await response.json(),
  );

  if (!result.success || result.data.data.slug !== slug) {
    throw new Error("Invalid public content response.");
  }

  return result.data.data;
}