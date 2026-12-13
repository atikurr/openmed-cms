import { requireAccount } from "@/lib/auth-server";
import styles from "@/components/account/account.module.scss";

export default async function Profile() {
  const actor = await requireAccount();
  return (
    <section className={styles.section}>
      <h1>Profile</h1>
      <h2>Assigned roles</h2>
      <p>{actor.roles.join(", ")}</p>
      <h2>Effective permissions</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {actor.permissions.map((key) => (
          <li key={key}>{key}</li>
        ))}
      </ul>
      <p>Personal details and editing are unavailable.</p>
      <a href="/admin/security">Manage sessions</a>
    </section>
  );
}
