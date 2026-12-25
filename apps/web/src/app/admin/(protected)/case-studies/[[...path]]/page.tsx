import { catalogRoute } from "@/components/catalog/route";

export const instant = false;

export default function CaseStudiesPage({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return catalogRoute("case-studies", params);
}