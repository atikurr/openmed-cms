import { Workspace } from "@/components/pages/workspace";
export const instant = false;
export default async function Pages({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Workspace mode="preview" id={(await params).id} />;
}
