
"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import Image from "next/image";

import {
  ChevronDown,
  MessageCircleQuestion,
} from "lucide-react";

import styles from "./faq.module.scss";

const questions = [
  {
    id: "services",
    question:
      "What services does OpenMed Solutions provide?",
    answer:
      "We support manufacturers, traders and healthcare organizations with medical device registration support, market access, technical and after-sales coordination, tender assistance and other related services in Bangladesh.",
  },
  {
    id: "registration",
    question:
      "How does the medical device registration process work in Bangladesh?",
    answer:
      "Registration requirements depend on the device classification and applicable regulations of the Directorate General of Drug Administration (DGDA). We support regulatory documentation, application coordination and registration follow-up.",
  },
  {
    id: "representation",
    question:
      "Can you represent our company as a local partner in Bangladesh?",
    answer:
      "We can discuss local representation, business coordination, market entry planning and potential partnerships based on your company's product portfolio, business objectives and applicable regulatory requirements.",
  },
  {
    id: "tenders",
    question:
      "Do you support tender participation and project bidding?",
    answer:
      "We provide tender-related coordination, documentation support, specification review and assistance with local healthcare project requirements. The scope of support depends on the individual tender or project.",
  },
] as const;

export function Faq() {
  const [active, setActive] = useState<string | null>(
    questions[0].id,
  );

  const sectionRef = useRef<HTMLElement>(null);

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

    let observer: IntersectionObserver | null = null;

    function reset() {
      observer?.disconnect();

      delete section.dataset.faqState;

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              section.dataset.faqState = "active";
            } else {
              delete section.dataset.faqState;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px",
        },
      );

      observer.observe(section);
    }

    reset();

    preference.addEventListener("change", reset);

    return () => {
      observer?.disconnect();

      preference.removeEventListener(
        "change",
        reset,
      );

      delete section.dataset.faqState;
    };
  }, []);

  function toggleQuestion(id: string) {
    setActive((current) =>
      current === id ? null : id,
    );
  }

  return (
    <section
      ref={sectionRef}
      id="faq"
      className={styles.section}
      aria-labelledby="faq-heading"
    >
      <div className={styles.container}>
        <div className={styles.panel}>
          <div className={styles.visual}>
            <Image
              src="/images/insights/faq.png"
              alt="Healthcare professional using a digital tablet"
              fill
              quality={85}
              sizes="(max-width: 767px) 90vw, 32vw"
              className={styles.image}
            />
          </div>

          <div className={styles.content}>
            <header className={styles.heading}>
              <div className={styles.headingIcon}>
                <MessageCircleQuestion
                  size={31}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </div>

              <div>
                <h2 id="faq-heading">
                  Frequently Asked Questions
                </h2>

                <p>
                  Find quick answers about medical
                  device registration, market access
                  and our services.
                </p>
              </div>
            </header>

            <div className={styles.accordion}>
              {questions.map((item) => {
                const expanded = active === item.id;

                const triggerId =
                  `faq-trigger-${item.id}`;

                const answerId =
                  `faq-answer-${item.id}`;

                return (
                  <div
                    key={item.id}
                    className={`${styles.item} ${
                      expanded ? styles.itemOpen : ""
                    }`}
                  >
                    <h3 className={styles.question}>
                      <button
                        id={triggerId}
                        type="button"
                        className={styles.trigger}
                        aria-expanded={expanded}
                        aria-controls={answerId}
                        onClick={() => {
                          toggleQuestion(item.id);
                        }}
                      >
                        <span>{item.question}</span>

                        <ChevronDown
                          size={19}
                          strokeWidth={2.2}
                          aria-hidden="true"
                          className={styles.chevron}
                        />
                      </button>
                    </h3>

                    <div
                      id={answerId}
                      role="region"
                      aria-labelledby={triggerId}
                      aria-hidden={!expanded}
                      className={styles.answerGrid}
                    >
                      <div className={styles.answerInner}>
                        <p className={styles.answer}>
                          {item.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
