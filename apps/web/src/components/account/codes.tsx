import { Button } from "@/components/ui/button";
import styles from "./account.module.scss";

export function RecoveryCodes({
  codes,
  finish,
}: {
  codes: string[];
  finish: () => void;
}) {
  return (
    <section className={styles.codes}>
      <h1>Save your recovery codes</h1>
      <p>Keep these private. Each works once and cannot be displayed again.</p>
      <ul>
        {codes.map((code, index) => (
          <li key={index}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <Button className={styles.primary} onClick={finish}>
        I saved my codes
      </Button>
    </section>
  );
}
