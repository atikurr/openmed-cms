import "server-only";

import {
  publicDetailResponse,
  publicListResponse,
  type PublicDetail,
  type PublicList,
} from "./contract";

import {
  publicNewsDetailResponse,
  publicNewsListResponse,
  publicNewsSlug,
  type PublicNewsDetail,
  type PublicNewsList,
} from "./news-contract";

import {
  publicRoutes,
  type PublicSection,
} from "./routes";

/* =========================================================
   TRUSTED PUBLIC API BASE
========================================================= */

function apiBase(): string {
  if (process.env.NODE_ENV === "development") {
    const configured =
      process.env.NEXT_PUBLIC_API_URL ??
      "http://127.0.0.1:5000/api/v1";

    const url = new URL(configured);

    if (
      url.protocol !== "http:" ||
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.port !== "5000" ||
      url.pathname.replace(/\/+$/, "") !== "/api/v1" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        "Invalid development public API URL.",
      );
    }

    return url.toString().replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV !== "production") {
    throw new Error(
      "Unsupported public API environment.",
    );
  }

  const configured = process.env.OPENMED_SITE_ORIGIN;

  if (!configured) {
    throw new Error(
      "Production site origin is not configured.",
    );
  }

  const origin = new URL(configured);

  if (
    origin.protocol !== "https:" ||
    origin.origin !== configured ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    ["localhost", "127.0.0.1", "[::1]"].includes(
      origin.hostname,
    )
  ) {
    throw new Error(
      "Invalid production site origin.",
    );
  }

  return `${origin.origin}/api/v1`;
}

/* =========================================================
   SERVER-ONLY PUBLIC REQUEST
========================================================= */

async function publicRequest(
  path: string,
): Promise<Response> {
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

/* =========================================================
   PAGINATION OPTIONS
========================================================= */

type ListOptions = {
  page?: number;
  limit?: number;
  search?: string;
};

function listQuery(options: ListOptions) {
  const query = new URLSearchParams({
    page: String(options.page ?? 1),

    limit: String(options.limit ?? 12),
  });

  if (options.search?.trim()) {
    query.set("search", options.search.trim());
  }

  return query.toString();
}

/* =========================================================
   EXISTING PUBLIC CONTENT LIST
========================================================= */

export async function getPublicList(
  section: PublicSection,
  options: ListOptions = {},
): Promise<PublicList> {
  const endpoint = publicRoutes[section].endpoint;

  const response = await publicRequest(
    `${endpoint}?${listQuery(options)}`,
  );

  if (!response.ok) {
    throw new Error(
      "Public content is unavailable.",
    );
  }

  const result = publicListResponse.safeParse(
    await response.json(),
  );

  if (!result.success) {
    throw new Error(
      "Invalid public content response.",
    );
  }

  return result.data;
}

/* =========================================================
   EXISTING PUBLIC CONTENT DETAILS
========================================================= */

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
    throw new Error(
      "Public content is unavailable.",
    );
  }

  const result = publicDetailResponse.safeParse(
    await response.json(),
  );

  if (
    !result.success ||
    result.data.data.slug !== slug
  ) {
    throw new Error(
      "Invalid public content response.",
    );
  }

  return result.data.data;
}

/* =========================================================
   PUBLIC NEWS LIST
========================================================= */

export async function getPublicNewsList(
  options: ListOptions = {},
): Promise<PublicNewsList> {
  const response = await publicRequest(
    `news?${listQuery(options)}`,
  );

  if (!response.ok) {
    throw new Error(
      "Public news is unavailable.",
    );
  }

  const result = publicNewsListResponse.safeParse(
    await response.json(),
  );

  if (!result.success) {
    throw new Error(
      "Invalid public news response.",
    );
  }

  return result.data;
}

/* =========================================================
   PUBLIC NEWS DETAILS
========================================================= */

export async function getPublicNewsDetail(
  slug: string,
): Promise<PublicNewsDetail | null> {
  const validated = publicNewsSlug.safeParse(slug);

  if (!validated.success) {
    return null;
  }

  const response = await publicRequest(
    `news/${encodeURIComponent(validated.data)}`,
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      "Public news is unavailable.",
    );
  }

  const result = publicNewsDetailResponse.safeParse(
    await response.json(),
  );

  if (
    !result.success ||
    result.data.data.slug !== validated.data
  ) {
    throw new Error(
      "Invalid public news response.",
    );
  }

  return result.data.data;
}