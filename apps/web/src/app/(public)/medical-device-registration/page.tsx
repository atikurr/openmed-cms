import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  ClipboardCheck,
  FileSearch,
  FileText,
  MessagesSquare,
  ShieldCheck,
  Workflow,
} from "lucide-react";

import styles from "@/components/public/site.module.scss";

export const metadata: Metadata = {
  title: "Medical Device Registration in Bangladesh",
  description:
    "Explore medical device regulatory guidance, documentation support, application coordination and registration follow-up with OpenMed Solutions in Bangladesh.",
};

const services = [
  {
    title: "Regulatory Assessment",
    description:
      "Review product information and identify relevant regulatory requirements for the intended Bangladesh market.",
    icon: FileSearch,
  },
  {
    title: "Documentation Support",
    description:
      "Support the preparation and organization of relevant technical, administrative and manufacturer documentation.",
    icon: FileText,
  },
  {
    title: "Application Coordination",
    description:
      "Assist with application preparation and coordination based on applicable regulatory procedures.",
    icon: Workflow,
  },
  {
    title: "Compliance Guidance",
    description:
      "Help manufacturers understand applicable compliance requirements and documentation expectations.",
    icon: ShieldCheck,
  },
  {
    title: "Registration Follow-up",
    description:
      "Coordinate follow-up activities and communication related to the registration process.",
    icon: ClipboardCheck,
  },
  {
    title: "Manufacturer Consultation",
    description:
      "Discuss product-specific requirements, local market considerations and potential next steps.",
    icon: MessagesSquare,
  },
];

const process = [
  {
    number: "01",
    title: "Initial Consultation",
    description:
      "Discuss your medical device, intended use and market objectives.",
  },
  {
    number: "02",
    title: "Requirement Assessment",
    description:
      "Review applicable requirements and available product documentation.",
  },
  {
    number: "03",
    title: "Application Preparation",
    description:
      "Organize relevant documents and coordinate application preparation.",
  },
  {
    number: "04",
    title: "Process Follow-up",
    description:
      "Support communication and follow-up during the regulatory process.",
  },
];

export default function MedicalDeviceRegistrationPage() {
  return (
    <>
      <section className={styles.pageHero}>
        <div className={styles.container}>
          <nav
            className={styles.breadcrumb}
            aria-label="Breadcrumb"
          >
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">
              Medical Device Registration
            </span>
          </nav>

          <div className={styles.pageHeroContent}>
            <span className={styles.eyebrow}>
              Regulatory & Compliance
            </span>

            <h1>
              Medical Device Registration in{" "}
              <span>Bangladesh.</span>
            </h1>

            <p>
              Professional regulatory and documentation support
              for medical device manufacturers and healthcare
              businesses exploring the Bangladesh market.
            </p>

            <Link
              href="/#contact"
              className={styles.primaryButton}
            >
              Discuss Registration Requirements
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section
        className={styles.section}
        aria-labelledby="support-heading"
      >
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>
              Our Regulatory Support
            </span>

            <h2 id="support-heading">
              How We Can Support Your Business
            </h2>

            <p>
              Structured assistance across the medical device
              registration process.
            </p>
          </div>

          <div className={styles.serviceGrid}>
            {services.map(({ title, description, icon: Icon }) => (
              <article
                key={title}
                className={styles.serviceCard}
              >
                <div className={styles.serviceIcon}>
                  <Icon size={26} aria-hidden="true" />
                </div>

                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className={`${styles.section} ${styles.softSection}`}
        aria-labelledby="process-heading"
      >
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <span className={styles.eyebrow}>
              Our Approach
            </span>

            <h2 id="process-heading">
              A Structured Registration Support Process
            </h2>
          </div>

          <div className={styles.programGrid}>
            {process.map((step) => (
              <article
                key={step.number}
                className={styles.programCard}
              >
                <span>Step {step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>

          <p className={styles.notice}>
            Applicable requirements and timelines depend on the
            medical device and current regulatory procedures.
            Registration decisions remain with the relevant
            regulatory authority.
          </p>
        </div>
      </section>

      <section className={styles.contactSection}>
        <div className={styles.container}>
          <div className={styles.contactInner}>
            <div>
              <h2>Planning to Enter the Bangladesh Market?</h2>

              <p>
                Discuss your medical device registration and
                local market requirements with OpenMed Solutions.
              </p>
            </div>

            <Link
              href="/#contact"
              className={styles.primaryButton}
            >
              Contact OpenMed
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}