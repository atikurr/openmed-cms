import { requireAccount } from "@/lib/auth-server";
import styles from "../account/account.module.scss";
import { identifier } from "./contract";
import { PageList, PageView } from "./views";

type Props = { mode: "list" | "new" | "edit" | "preview"; id?: string };

export async function Workspace({ mode, id }: Props) {
  const { permissions } = await requireAccount();
  const access = {
    edit: permissions.includes("pages.edit"),
    publish: permissions.includes("pages.publish"),
  };
  if (
    !permissions.includes("pages.read") ||
    ((mode === "new" || mode === "edit") && !access.edit)
  ) {
    return <h1>Access denied</h1>;
  }
  if (
    (mode === "preview" || mode === "edit") &&
    !identifier.safeParse(id).success
  )
    return <h1>Page unavailable</h1>;
  return (
    <section className={styles.section}>
      {mode === "list" ? (
        <PageList access={access} />
      ) : (
        <PageView
          key={id}
          id={id}
          access={access}
          preview={mode === "preview"}
        />
      )}
    </section>
  );
}
