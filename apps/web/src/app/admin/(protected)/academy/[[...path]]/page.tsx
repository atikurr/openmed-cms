import { catalogRoute } from "@/components/catalog/route";

export const instant = false;

export default function AcademyPage({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return catalogRoute("training-programs", params);
}