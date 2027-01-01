
import type { PublicDetail } from "@/lib/public/contract";

import styles from "./catalog.module.scss";

type Props = {
  details: PublicDetail["details"];
};

const categoryLabels = {
  medical_device_registration:
    "Medical Device Registration",

  manufacturer_market_access:
    "Manufacturer Market Access",

  bangladesh_desk:
    "Bangladesh Desk",

  regulatory:
    "Regulatory Services",

  tender_project:
    "Tender & Project Support",

  traders_epc:
    "Traders & EPC",

  technical_after_sales:
    "Technical & After-Sales Support",

  healthcare_ai:
    "Healthcare AI",

  academy:
    "OpenMed Academy",
} as const;

function formatLabel(value: string) {
  return value
    .split("-")
    .map(
      (word) =>
        word.charAt(0).toUpperCase() +
        word.slice(1),
    )
    .join(" ");
}

function formatPrice(
  minorUnits: number,
  currency: string,
) {
  const formatter = new Intl.NumberFormat(
    "en-BD",
    {
      style: "currency",
      currency,
    },
  );

  const digits =
    formatter.resolvedOptions()
      .maximumFractionDigits ?? 2;

  return formatter.format(
    minorUnits / 10 ** digits,
  );
}

function FeatureList({
  items,
}: {
  items: string[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <ul className={styles.featureList}>
      {items.map((item, index) => (
        <li key={`${index}-${item}`}>
          {item}
        </li>
      ))}
    </ul>
  );
}

export function CatalogDetails({
  details,
}: Props) {
  if ("category" in details) {
    return (
      <section className={styles.detailPanel}>
        <h2>Service Information</h2>

        <dl className={styles.detailFields}>
          <div className={styles.detailField}>
            <dt>Service Category</dt>

            <dd>
              {categoryLabels[details.category]}
            </dd>
          </div>
        </dl>
      </section>
    );
  }

  if ("application" in details) {
    if (!details.application.trim()) {
      return null;
    }

    return (
      <section className={styles.detailPanel}>
        <h2>Technology Application</h2>

        <p>{details.application}</p>
      </section>
    );
  }

  if ("modules" in details) {
    if (details.modules.length === 0) {
      return null;
    }

    return (
      <section className={styles.detailPanel}>
        <h2>Program Modules</h2>

        <FeatureList items={details.modules} />
      </section>
    );
  }

  if ("tier" in details) {
    return (
      <section className={styles.detailPanel}>
        <h2>Package Information</h2>

        <dl className={styles.detailFields}>
          <div className={styles.detailField}>
            <dt>Package Tier</dt>
            <dd>{details.tier}</dd>
          </div>

          <div className={styles.detailField}>
            <dt>Package Price</dt>

            <dd>
              {details.price
                ? formatPrice(
                    details.price.minorUnits,
                    details.price.currency,
                  )
                : "Contact for pricing"}
            </dd>
          </div>
        </dl>

        {details.features.length > 0 && (
          <>
            <h3>Included Features</h3>

            <FeatureList
              items={details.features}
            />
          </>
        )}
      </section>
    );
  }

  if ("tags" in details) {
    if (details.tags.length === 0) {
      return null;
    }

    return (
      <section className={styles.detailPanel}>
        <h2>Topics</h2>

        <div className={styles.tags}>
          {details.tags.map((tag, index) => (
            <span
              key={`${index}-${tag}`}
              className={styles.tag}
            >
              {formatLabel(tag)}
            </span>
          ))}
        </div>
      </section>
    );
  }

  if ("challenge" in details) {
    return (
      <section className={styles.detailPanel}>
        <h2>Case Study Overview</h2>

        <div className={styles.detailFields}>
          <div className={styles.detailField}>
            <h3>Challenge</h3>

            <p>{details.challenge}</p>
          </div>

          <div className={styles.detailField}>
            <h3>Outcome</h3>

            <p>{details.outcome}</p>
          </div>
        </div>
      </section>
    );
  }

  if ("audience" in details) {
    return (
      <section className={styles.detailPanel}>
        <h2>Training Information</h2>

        <dl className={styles.detailFields}>
          <div className={styles.detailField}>
            <dt>Target Audience</dt>

            <dd>{details.audience}</dd>
          </div>

          {details.durationMinutes !== undefined && (
            <div className={styles.detailField}>
              <dt>Program Duration</dt>

              <dd>
                {details.durationMinutes} minutes
              </dd>
            </div>
          )}
        </dl>
      </section>
    );
  }

  return null;
}
