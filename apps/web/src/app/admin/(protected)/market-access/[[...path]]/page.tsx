import { catalogRoute } from "@/components/catalog/route";
export const instant = false;
export default function CatalogPage({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return catalogRoute("market-access", params);
}
