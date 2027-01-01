"use client";

import Image from "next/image";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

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

import {
  loadContactConfiguration,
  sendContactInquiry,
  contactErrorMessage,
  type ContactConfiguration,
} from "@/lib/public/contact-client";

import styles from "./contact.module.scss";

/* =========================================================
   DEFAULT DROPDOWN OPTIONS
========================================================= */

const services = [
  {
    value: "medical-device-registration",
    label: "Medical Device Registration",
  },
  {
    value: "market-access",
    label: "Bangladesh Market Access Program",
  },
  {
    value: "manufacturer-support",
    label: "Manufacturer Support",
  },
  {
    value: "bangladesh-desk",
    label: "Bangladesh Desk",
  },
  {
    value: "healthcare-technologies",
    label: "Healthcare Technologies",
  },
  {
    value: "tender-project",
    label: "Tender & Project Support",
  },
  {
    value: "traders-epc",
    label: "Traders & EPC Support",
  },
  {
    value: "technical-support",
    label: "Technical & After-Sales Support",
  },
  {
    value: "hospital-planning",
    label: "Hospital & Laboratory Planning",
  },
  {
    value: "doctor-branding",
    label: "Hospital & Doctor Branding",
  },
  {
    value: "supplier-support",
    label: "Device Supplier Support",
  },
  {
    value: "academy",
    label: "OpenMed Academy",
  },
  {
    value: "other",
    label: "Other Business Inquiry",
  },
];

const countries = [
  { value: "bd", label: "Bangladesh" },
  { value: "cn", label: "China" },
  { value: "in", label: "India" },
  { value: "jp", label: "Japan" },
  { value: "kr", label: "South Korea" },
  { value: "us", label: "United States" },
  { value: "gb", label: "United Kingdom" },
  { value: "de", label: "Germany" },
  { value: "fr", label: "France" },
  { value: "it", label: "Italy" },
  { value: "nl", label: "Netherlands" },
  { value: "ch", label: "Switzerland" },
  { value: "sg", label: "Singapore" },
  { value: "my", label: "Malaysia" },
  { value: "th", label: "Thailand" },
  { value: "id", label: "Indonesia" },
  { value: "ae", label: "United Arab Emirates" },
  { value: "sa", label: "Saudi Arabia" },
  { value: "au", label: "Australia" },
  { value: "ca", label: "Canada" },
  { value: "other", label: "Other" },
];

/* =========================================================
   CONTACT COMPONENT
========================================================= */

export function Contact() {
  const sectionRef = useRef<HTMLElement>(null);

  const submitting = useRef(false);

  const [status, setStatus] = useState("");

  const [configuration, setConfiguration] =
    useState<ContactConfiguration | null>(null);

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [reload, setReload] = useState(0);

  const [selectedCountry, setSelectedCountry] =
    useState("");

  const [selectedService, setSelectedService] =
    useState("");

  /* -----------------------------------------------------
     KEEP DROPDOWNS AVAILABLE
  ----------------------------------------------------- */

  const countryOptions =
    configuration?.countries ?? countries;

  const serviceOptions =
    configuration?.services ?? services;

  /* -----------------------------------------------------
     LOAD CONTACT CONFIGURATION
  ----------------------------------------------------- */

  useEffect(() => {
    const controller = new AbortController();

    void loadContactConfiguration(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        setConfiguration(result);

        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }

        setConfiguration(null);

        setLoading(false);

        setStatus(
          "Online submission is temporarily unavailable. Please retry loading the form or contact us directly by email.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [reload]);

  function retryConfiguration() {
    setConfiguration(null);

    setLoading(true);

    setStatus("");

    setReload((value) => value + 1);
  }

  /* -----------------------------------------------------
     CONTACT SECTION ANIMATION
  ----------------------------------------------------- */

  useEffect(() => {
    const element = sectionRef.current;

    if (
      !element ||
      !("IntersectionObserver" in window)
    ) {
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

      targets.forEach((target) =>
        observer?.observe(target),
      );
    }

    configureObserver();

    preference.addEventListener(
      "change",
      configureObserver,
    );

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

  /* -----------------------------------------------------
     SUBMIT INQUIRY
  ----------------------------------------------------- */

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      submitting.current ||
      !configuration
    ) {
      return;
    }

    const element = event.currentTarget;

    const form = new FormData(element);

    const read = (key: string) =>
      String(form.get(key) ?? "").trim();

    const name = read("name");

    const company = read("company");

    const email = read("email");

    const phone = read("phone").replace(/[\s()-]/g, "");

    const country = read("country");

    const service = read("service");

    const message = read("message");

    if (!name || !email || !service || !message) {
      setStatus("Please complete all required fields.");
      return;
    }

    if (
      phone &&
      !/^\+[1-9]\d{7,14}$/.test(phone)
    ) {
      setStatus(
        "Please enter a valid phone number including the international country code.",
      );

      return;
    }

    if (
      !configuration.services.some(
        (item) => item.value === service,
      )
    ) {
      setStatus("Please select a valid service.");
      return;
    }

    if (
      country &&
      !configuration.countries.some(
        (item) => item.value === country,
      )
    ) {
      setStatus("Please select a valid country.");
      return;
    }

    if (form.get("inquiry") !== "on") {
      setStatus("Please confirm your consent before submitting.");
      return;
    }

    submitting.current = true;

    setBusy(true);

    setStatus("");

    try {
      const result = await sendContactInquiry({
        formVersion: configuration.formVersion,

        noticeVersion: configuration.noticeVersion,

        inquiry: true,

        answers: {
          contact_name: name,
          organization: company || undefined,
          email,
          phone: phone || undefined,
          country: country || undefined,
          service,
          message,
        },
      });

      element.reset();

      setSelectedCountry("");

      setSelectedService("");

      setStatus(
        result.message +
          " Reference: " +
          result.reference,
      );
    } catch (error) {
      setStatus(contactErrorMessage(error));
    } finally {
      submitting.current = false;

      setBusy(false);
    }
  }

  /* =========================================================
     CONTACT UI
  ========================================================= */

  return (
    <section
      ref={sectionRef}
      id="contact"
      className={styles.section}
      aria-labelledby="contact-heading"
    >
      <div
        className={styles.graphics}
        aria-hidden="true"
      >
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
          {/* OFFICE INFORMATION */}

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

                <figcaption
                  className={styles.imageCaption}
                >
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
                    <MapPin
                      size={23}
                      aria-hidden="true"
                    />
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
                    <Phone
                      size={22}
                      aria-hidden="true"
                    />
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
                    <Mail
                      size={23}
                      aria-hidden="true"
                    />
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

          {/* CONTACT FORM */}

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
                aria-busy={busy}
              >
                <div className={styles.fields}>
                  {/* NAME */}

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
                        disabled={busy}
                        required
                      />
                    </div>
                  </div>

                  {/* COMPANY */}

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
                        disabled={busy}
                      />
                    </div>
                  </div>

                  {/* EMAIL */}

                  <div className={styles.field}>
                    <label htmlFor="contact-email">
                      Business Email <span>*</span>
                    </label>

                    <div className={styles.control}>
                      <Mail
                        size={18}
                        aria-hidden="true"
                      />

                      <input
                        id="contact-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="Enter your business email"
                        maxLength={254}
                        disabled={busy}
                        required
                      />
                    </div>
                  </div>

                  {/* PHONE */}

                  <div className={styles.field}>
                    <label htmlFor="contact-phone">
                      Phone Number
                    </label>

                    <div className={styles.control}>
                      <Phone
                        size={18}
                        aria-hidden="true"
                      />

                      <input
                        id="contact-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="Include country code"
                        maxLength={40}
                        disabled={busy}
                      />
                    </div>
                  </div>

                  {/* COUNTRY DROPDOWN */}

                  <div className={styles.field}>
                    <label htmlFor="contact-country">
                      Country
                    </label>

                    <div className={styles.control}>
                      <Globe2
                        size={18}
                        aria-hidden="true"
                      />

                      <select
                        id="contact-country"
                        name="country"
                        autoComplete="country-name"
                        value={selectedCountry}
                        onChange={(event) =>
                          setSelectedCountry(
                            event.currentTarget.value,
                          )
                        }
                        disabled={busy}
                      >
                        <option value="">
                          Select your country
                        </option>

                        {countryOptions.map((country) => (
                          <option
                            key={country.value}
                            value={country.value}
                          >
                            {country.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* SERVICE DROPDOWN */}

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
                        value={selectedService}
                        onChange={(event) =>
                          setSelectedService(
                            event.currentTarget.value,
                          )
                        }
                        disabled={busy}
                        required
                      >
                        <option value="" disabled>
                          Select a service
                        </option>

                        {serviceOptions.map((service) => (
                          <option
                            key={service.value}
                            value={service.value}
                          >
                            {service.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* MESSAGE */}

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
                      disabled={busy}
                      required
                    />
                  </div>

                  {/* CONSENT */}

                  {configuration && (
                    <div className={styles.fullWidth}>
                      <label
                        htmlFor="contact-inquiry-consent"
                        className={styles.consent}
                      >
                        <input
                          id="contact-inquiry-consent"
                          name="inquiry"
                          type="checkbox"
                          disabled={busy}
                          required
                        />

                        <span>
                          {configuration.inquiryText}
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                {/* SUBMISSION */}

                <div className={styles.actions}>
                  <button
                    type="submit"
                    className={styles.submit}
                    disabled={
                      busy ||
                      loading ||
                      !configuration
                    }
                  >
                    <Send
                      size={19}
                      aria-hidden="true"
                    />

                    {busy
                      ? "Sending Inquiry..."
                      : loading
                        ? "Loading Form..."
                        : "Send Inquiry"}

                    <ArrowRight
                      size={18}
                      aria-hidden="true"
                    />
                  </button>

                  <p className={styles.formNote}>
                    Please do not include sensitive
                    patient or medical information.
                  </p>
                </div>

                {!configuration && !loading && (
                  <button
                    type="button"
                    onClick={retryConfiguration}
                    className={styles.retry}
                  >
                    Retry loading form
                  </button>
                )}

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