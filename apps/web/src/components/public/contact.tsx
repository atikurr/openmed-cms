"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  Globe2,
  Layers3,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  UserRound,
} from "lucide-react";

import styles from "./contact.module.scss";

const services = [
  "Medical Device Registration",
  "Bangladesh Market Access Program",
  "Manufacturer Support",
  "Bangladesh Desk",
  "Healthcare Technologies",
  "Tender & Project Support",
  "Traders & EPC Support",
  "Technical & After-Sales Support",
  "Hospital & Laboratory Planning",
  "Hospital & Doctor Branding",
  "Device Supplier Support",
  "OpenMed Academy",
  "Other Business Inquiry",
];

const countries = [
  "Bangladesh",
  "China",
  "India",
  "Japan",
  "South Korea",
  "United States",
  "United Kingdom",
  "Germany",
  "France",
  "Italy",
  "Netherlands",
  "Switzerland",
  "Singapore",
  "Malaysia",
  "Thailand",
  "Indonesia",
  "United Arab Emirates",
  "Saudi Arabia",
  "Australia",
  "Canada",
  "Other",
];

export function Contact() {
  const sectionRef = useRef<HTMLElement>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const element = sectionRef.current;

    if (!element || !("IntersectionObserver" in window)) {
      return;
    }

    const section: HTMLElement = element;
    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-contact-motion]",
      ),
    );

    let observer: IntersectionObserver | undefined;

    function configureObserver() {
      observer?.disconnect();

      targets.forEach((target) => {
        delete target.dataset.contactState;
      });

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.contactState = "active";
            } else {
              delete target.dataset.contactState;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px",
        },
      );

      targets.forEach((target) => {
        observer?.observe(target);
      });
    }

    configureObserver();

    preference.addEventListener("change", configureObserver);

    return () => {
      observer?.disconnect();

      preference.removeEventListener(
        "change",
        configureObserver,
      );

      targets.forEach((target) => {
        delete target.dataset.contactState;
      });
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = new FormData(event.currentTarget);

    const read = (key: string) =>
      String(form.get(key) ?? "").trim();

    const name = read("name");
    const company = read("company");
    const email = read("email");
    const phone = read("phone");
    const country = read("country");
    const service = read("service");
    const message = read("message");

    if (!name || !email || !service || !message) {
      setStatus("Please complete all required fields.");
      return;
    }

    const subject = `Business Inquiry: ${service}`;

    const body = [
      "Dear OpenMed Solutions,",
      "",
      `Name: ${name}`,
      `Company: ${company || "Not provided"}`,
      `Business email: ${email}`,
      `Phone: ${phone || "Not provided"}`,
      `Country: ${country || "Not provided"}`,
      `Interested service: ${service}`,
      "",
      "Message:",
      message,
      "",
      "Kind regards,",
      name,
    ].join("\n");

    const mailto =
      "mailto:openmedsolutions@gmail.com" +
      `?subject=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body)}`;

    setStatus(
      "An email draft will open in your email application. " +
        "Please review and send it to complete your inquiry. " +
        "If it does not open, contact us directly by email.",
    );

    window.location.href = mailto;
  }

  return (
    <section
      ref={sectionRef}
      id="contact"
      className={styles.section}
      aria-labelledby="contact-heading"
    >
      <div className={styles.graphics} aria-hidden="true">
        <svg
          className={styles.topGraphic}
          viewBox="0 0 420 190"
          fill="none"
        >
          <path
            d="M0 0H420C320 85 180 150 0 170V0Z"
            fill="#18B185"
            opacity=".07"
          />
          <path
            d="M0 0H310C220 75 110 110 0 120V0Z"
            fill="#18B185"
            opacity=".13"
          />
        </svg>

        <svg
          className={styles.rightGraphic}
          viewBox="0 0 420 300"
          fill="none"
        >
          <path
            d="M420 0C200 20 40 150 0 300H420V0Z"
            fill="#18B185"
            opacity=".06"
          />
          <path
            d="M420 70C260 90 160 190 100 300H420V70Z"
            fill="#18B185"
            opacity=".08"
          />
        </svg>
      </div>

      <div className={styles.container}>
        <header
          className={styles.heading}
          data-contact-motion="heading"
        >
          <div className={styles.eyebrow}>
            <span aria-hidden="true" />
            Get in Touch
            <span aria-hidden="true" />
          </div>

          <h2 id="contact-heading">
            Contact <span>OpenMed</span> Solutions
          </h2>

          <p>
            Discuss your requirements, explore partnership
            opportunities or get professional guidance on
            medical device registration and market access
            in Bangladesh.
          </p>
        </header>

        <div className={styles.grid}>
          <div
            className={styles.infoWrapper}
            data-contact-motion="info"
          >
            <article className={styles.infoCard}>
              <figure className={styles.visual}>
                <Image
                  src="/images/contact/office-reception.png"
                  alt="Illustrative modern healthcare business reception"
                  fill
                  quality={85}
                  sizes="(max-width: 767px) 90vw, 480px"
                  className={styles.image}
                />

                <figcaption className={styles.imageCaption}>
                  Illustrative image
                </figcaption>

                <svg
                  className={styles.imageWave}
                  viewBox="0 0 500 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M0 100C280 100 430 65 500 0V100Z"
                    fill="#ffffff"
                  />
                  <path
                    d="M80 100C310 100 450 62 500 15V100Z"
                    fill="#18B185"
                  />
                  <path
                    d="M0 100C300 100 460 85 500 45V100Z"
                    fill="#eaf6f1"
                  />
                </svg>
              </figure>

              <address className={styles.details}>
                <div className={styles.detail}>
                  <span className={styles.detailIcon}>
                    <MapPin size={23} aria-hidden="true" />
                  </span>

                  <div>
                    <h3>Our Office</h3>
                    <p>
                      House: Rose Garden, 8B, West Nandi
                      Para, Khilgaon, Dhaka, Bangladesh
                    </p>
                  </div>
                </div>

                <div className={styles.detail}>
                  <span className={styles.detailIcon}>
                    <Phone size={22} aria-hidden="true" />
                  </span>

                  <div>
                    <h3>Phone</h3>
                    <a href="tel:+8801970040259">
                      +880 1970-040259
                    </a>
                  </div>
                </div>

                <div className={styles.detail}>
                  <span className={styles.detailIcon}>
                    <Mail size={23} aria-hidden="true" />
                  </span>

                  <div>
                    <h3>Email</h3>
                    <a href="mailto:openmedsolutions@gmail.com">
                      openmedsolutions@gmail.com
                    </a>
                  </div>
                </div>
              </address>
            </article>
          </div>

          <div
            className={styles.formWrapper}
            data-contact-motion="form"
          >
            <div className={styles.formCard}>
              <div className={styles.formHeading}>
                <span className={styles.formIcon}>
                  <MessageSquare
                    size={27}
                    aria-hidden="true"
                  />
                </span>

                <div>
                  <h3>Send Us an Inquiry</h3>
                  <p>
                    Tell us about your business requirements.
                  </p>
                </div>
              </div>

              <form
                className={styles.form}
                onSubmit={handleSubmit}
              >
                <div className={styles.fields}>
                  <div className={styles.field}>
                    <label htmlFor="contact-name">
                      Your Name <span>*</span>
                    </label>

                    <div className={styles.control}>
                      <UserRound
                        size={18}
                        aria-hidden="true"
                      />

                      <input
                        id="contact-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        placeholder="Enter your full name"
                        maxLength={120}
                        required
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="contact-company">
                      Company Name
                    </label>

                    <div className={styles.control}>
                      <Building2
                        size={18}
                        aria-hidden="true"
                      />

                      <input
                        id="contact-company"
                        name="company"
                        type="text"
                        autoComplete="organization"
                        placeholder="Your company / organization"
                        maxLength={160}
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="contact-email">
                      Business Email <span>*</span>
                    </label>

                    <div className={styles.control}>
                      <Mail size={18} aria-hidden="true" />

                      <input
                        id="contact-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="Enter your business email"
                        maxLength={254}
                        required
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="contact-phone">
                      Phone Number
                    </label>

                    <div className={styles.control}>
                      <Phone size={18} aria-hidden="true" />

                      <input
                        id="contact-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="Include country code"
                        maxLength={40}
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="contact-country">
                      Country
                    </label>

                    <div className={styles.control}>
                      <Globe2 size={18} aria-hidden="true" />

                      <select
                        id="contact-country"
                        name="country"
                        autoComplete="country-name"
                        defaultValue=""
                      >
                        <option value="">
                          Select your country
                        </option>

                        {countries.map((country) => (
                          <option
                            key={country}
                            value={country}
                          >
                            {country}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="contact-service">
                      Interested Service <span>*</span>
                    </label>

                    <div className={styles.control}>
                      <Layers3
                        size={18}
                        aria-hidden="true"
                      />

                      <select
                        id="contact-service"
                        name="service"
                        defaultValue=""
                        required
                      >
                        <option value="" disabled>
                          Select a service
                        </option>

                        {services.map((service) => (
                          <option
                            key={service}
                            value={service}
                          >
                            {service}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div
                    className={`${styles.field} ${styles.fullWidth}`}
                  >
                    <label htmlFor="contact-message">
                      Your Message <span>*</span>
                    </label>

                    <textarea
                      id="contact-message"
                      name="message"
                      placeholder="Briefly describe your requirement, project or inquiry..."
                      rows={4}
                      maxLength={1500}
                      required
                    />
                  </div>
                </div>

                <div className={styles.actions}>
                  <button
                    type="submit"
                    className={styles.submit}
                  >
                    <Send size={19} aria-hidden="true" />
                    Send Inquiry by Email
                    <ArrowRight
                      size={18}
                      aria-hidden="true"
                    />
                  </button>

                  <p className={styles.formNote}>
                    Opens your email application.
                    Please do not include sensitive
                    patient information.
                  </p>
                </div>

                {status && (
                  <p
                    className={styles.status}
                    role="status"
                  >
                    {status}
                  </p>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}