import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/auth-server";
import { Catalog } from "@/components/catalog/catalog";
import { identifier } from "@/components/pages/contract";

const kinds = [
  "services",
  "technologies",
  "market-access",
  "packages",
  "posts",
  "case-studies",
  "training-programs",
];

export async function catalogRoute(
  first: string,
  params: Promise<{ path?: string[] }>,
) {
  const parts = [...((await params).path ?? [])];

  const kind =
    first === "market-access" && parts[0] === "packages"
      ? parts.shift()
      : first;

  if (!kind || !kinds.includes(kind) || first === "packages") {
    notFound();
  }

  const [id, action] = parts;

  if (
    parts.length &&
    !(parts.length === 1 && id === "new") &&
    !(
      parts.length === 2 &&
      identifier.safeParse(id).success &&
      ["edit", "preview"].includes(action)
    )
  ) {
    notFound();
  }

  const { permissions } = await requireAccount();

  const edit = permissions.includes("pages.edit");

  if (
    !permissions.includes("pages.read") ||
    (!edit && (id === "new" || action === "edit"))
  ) {
    return <h1>Access denied</h1>;
  }

  return (
    <Catalog
      key={[kind, ...parts].join("/")}
      kind={kind}
      id={id}
      preview={action === "preview"}
      edit={edit}
      publish={permissions.includes("pages.publish")}
    />
  );
}
