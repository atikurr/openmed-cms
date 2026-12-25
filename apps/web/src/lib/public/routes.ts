export const publicRoutes = {
  services: {
    endpoint: "services",
    title: "Our Services",
    description:
      "Explore healthcare technology and professional support services.",
  },
  technologies: {
    endpoint: "technologies",
    title: "Technologies",
    description:
      "Explore healthcare technologies and their applications.",
  },
  "market-access": {
    endpoint: "market-access",
    title: "Market Access",
    description:
      "Explore market entry and business development programs.",
  },
  packages: {
    endpoint: "packages",
    title: "Market Access Packages",
    description:
      "Explore structured market access support packages.",
  },
  blog: {
    endpoint: "posts",
    title: "Insights and Articles",
    description:
      "Explore healthcare industry insights and updates.",
  },
  "case-studies": {
    endpoint: "case-studies",
    title: "Case Studies",
    description:
      "Explore published projects and professional experiences.",
  },
  academy: {
    endpoint: "training-programs",
    title: "OpenMed Academy",
    description:
      "Explore professional learning and training programs.",
  },
} as const;

export type PublicSection = keyof typeof publicRoutes;

export function isPublicSection(
  value: string,
): value is PublicSection {
  return Object.prototype.hasOwnProperty.call(
    publicRoutes,
    value,
  );
}

export function contentPath(
  section: PublicSection,
  slug: string,
): string {
  return `/${section}/${encodeURIComponent(slug)}`;
}