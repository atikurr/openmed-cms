import Link from "next/link";

import { requireAccount } from "@/lib/auth-server";
import styles from "@/components/account/account.module.scss";

// This segment must wait for the current session or redirect.
export const instant = false;

export default async function Profile() {
  const actor = await requireAccount();
  return (
    <section className={styles.section}>
      <h1>Profile</h1>
      <section aria-labelledby="assigned-roles">
        <h2 id="assigned-roles">Assigned roles</h2>
        <p>{actor.roles.join(", ")}</p>
      </section>
      <section aria-labelledby="effective-permissions">
        <h2 id="effective-permissions">Effective permissions</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {actor.permissions.map((key) => (
            <li key={key}>{key}</li>
          ))}
        </ul>
      </section>
      <p>Personal details and editing are unavailable.</p>
      <Link href="/admin/security" prefetch={false}>
        Manage sessions
      </Link>
    </section>
  );
}
