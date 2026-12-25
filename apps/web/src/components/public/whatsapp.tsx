import styles from "./whatsapp.module.scss";

const whatsappNumber = "8801970040259";

const defaultMessage =
  "Hello OpenMed Solutions, I would like to learn more about your services.";

const whatsappUrl =
  `https://wa.me/${whatsappNumber}` +
  `?text=${encodeURIComponent(defaultMessage)}`;

export function WhatsApp() {
  return (
    <div className={styles.wrapper}>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.button}
        aria-label="Chat with OpenMed Solutions on WhatsApp (opens in a new tab)"
      >
        <span
          className={styles.pulse}
          aria-hidden="true"
        />

        <svg
          className={styles.icon}
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.693.626.712.226 1.36.194 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
          <path d="M12.004 0C5.374 0 .003 5.373.003 12.001c0 2.116.554 4.181 1.606 6.003L0 24l6.145-1.612a11.97 11.97 0 0 0 5.856 1.492h.005C18.633 23.88 24 18.508 24 11.88A11.93 11.93 0 0 0 12.004 0zm.001 21.855h-.004a9.95 9.95 0 0 1-5.074-1.39l-.364-.216-3.647.956.973-3.552-.237-.374a9.94 9.94 0 0 1-1.525-5.278c.002-5.496 4.475-9.968 9.881-9.968a9.93 9.93 0 0 1 7.05 2.921 9.92 9.92 0 0 1 2.919 7.05c-.002 5.497-4.475 9.851-9.972 9.851z" />
        </svg>

        <span
          className={styles.tooltip}
          aria-hidden="true"
        >
          Chat with us
        </span>
      </a>
    </div>
  );
}