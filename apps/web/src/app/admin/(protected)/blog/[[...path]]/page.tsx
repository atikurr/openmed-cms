import { catalogRoute } from "@/components/catalog/route";

export const instant = false;

export default function BlogPage({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return catalogRoute("posts", params);
}