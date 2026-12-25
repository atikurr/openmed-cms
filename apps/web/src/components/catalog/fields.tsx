import { useState, useEffect } from "react";
import { contentRequest } from "@/lib/auth-client";
import { row, type Item } from "./contract";

const modules = [
  "A - Product Introduction",
  "B - Find the Right Dealer",
  "C - Trial and Pricing",
  "D - Exhibition Launch",
];

const categories = [
  "medical_device_registration",
  "manufacturer_market_access",
  "bangladesh_desk",
  "regulatory",
  "tender_project",
  "traders_epc",
  "technical_after_sales",
  "healthcare_ai",
  "academy",
];

export function Fields({ kind, initial }: { kind: string; initial?: Item }) {
  const details = initial?.details;
  const [choices, setChoices] = useState<Item[] | null>();

  useEffect(() => {
    if (kind !== "packages" && kind !== "technologies") {
      return;
    }

    let active = true;

    contentRequest(
      "catalog/" +
        (kind === "packages" ? "market-access" : "services") +
        "?limit=100",
    )
      .then((result) => {
        if (!active) return;

        const items = row.array().parse(result.data);

        const selected =
          kind === "technologies"
            ? initial?.relatedServiceIds
            : initial?.details.included?.map((item) => item.programId);

        setChoices(
          selected?.some((id) => !items.some((item) => item.id === id))
            ? null
            : items,
        );
      })
      .catch(() => {
        if (active) setChoices(null);
      });

    return () => {
      active = false;
    };
  }, [kind, initial]);

  if (kind === "posts") {
    return (
      <label>
        Tags
        <textarea
          name="tags"
          className="rounded border p-3"
          rows={4}
          defaultValue={details?.tags?.join("\n")}
          placeholder="medical-devices"
        />
        <small>Enter up to 12 unique slug-style tags, one per line.</small>
      </label>
    );
  }

  if (kind === "case-studies") {
    return (
      <>
        <label>
          Challenge
          <textarea
            name="challenge"
            className="rounded border p-3"
            rows={5}
            required
            maxLength={1000}
            defaultValue={details?.challenge}
          />
        </label>

        <label>
          Outcome
          <textarea
            name="outcome"
            className="rounded border p-3"
            rows={5}
            required
            maxLength={1000}
            defaultValue={details?.outcome}
          />
        </label>
      </>
    );
  }

  if (kind === "training-programs") {
    return (
      <>
        <label>
          Target audience
          <input
            name="audience"
            required
            maxLength={160}
            defaultValue={details?.audience}
          />
        </label>

        <label>
          Duration in minutes (optional)
          <input
            name="durationMinutes"
            type="number"
            min={1}
            max={100000}
            step={1}
            defaultValue={details?.durationMinutes}
          />
        </label>
      </>
    );
  }

  if (kind === "services") {
    return (
      <label>
        Category
        <select name="category" defaultValue={details?.category}>
          {categories.map((value) => (
            <option key={value} value={value}>
              {value.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (kind === "market-access") {
    return (
      <fieldset>
        <legend>Program modules</legend>

        {modules.map((label) => (
          <label key={label}>
            {label}
            <input
              name="module"
              defaultValue={
                details?.modules
                  ?.find((value) => value.startsWith(label[0] + " - "))
                  ?.slice(4) ?? (initial ? "" : label.slice(4))
              }
            />
          </label>
        ))}
      </fieldset>
    );
  }

  if (kind !== "technologies" && kind !== "packages") {
    return <p role="alert">Unsupported content type.</p>;
  }

  if (choices === null) {
    return (
      <p role="alert">
        Cannot load all selected references. Reload before saving.
      </p>
    );
  }

  if (!choices) {
    return <p role="status">Loading choices...</p>;
  }

  if (kind === "technologies") {
    return (
      <>
        <label>
          Application
          <input
            name="application"
            required
            maxLength={500}
            defaultValue={details?.application}
          />
        </label>

        <label>
          Related services
          <select
            multiple
            name="services"
            defaultValue={initial?.relatedServiceIds}
          >
            {choices.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      </>
    );
  }

  return (
    <>
      <label>
        Tier
        <select name="tier" defaultValue={details?.tier}>
          {["Starter", "Growth", "Complete"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>

      <label>
        Features (one per line)
        <textarea
          className="rounded border p-3"
          name="features"
          required
          defaultValue={details?.features?.join("\n")}
        />
      </label>

      <label>
        Included modules
        <select
          required
          multiple
          name="included"
          defaultValue={details?.included?.map(
            (item) => item.programId + "/" + item.key,
          )}
        >
          {choices.flatMap((item) =>
            item.details.modules?.map((label) => (
              <option key={item.id + label} value={item.id + "/" + label[0]}>
                {item.title} - {label}
              </option>
            )),
          )}
        </select>
      </label>

      <label>
        Price in minor units (optional)
        <input
          name="price"
          type="number"
          min={0}
          defaultValue={details?.price?.minorUnits}
        />
      </label>

      <label>
        Currency
        <input
          name="currency"
          pattern="[A-Z]{3}"
          defaultValue={details?.price?.currency}
        />
      </label>
    </>
  );
}

export function attributes(kind: string, form: FormData) {
  if (kind === "posts") {
    const tags = String(form.get("tags") ?? "")
      .split("\n")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);

    if (
      tags.length > 12 ||
      new Set(tags).size !== tags.length ||
      tags.some((tag) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag))
    ) {
      throw new Error("Invalid tags");
    }

    return { tags };
  }

  if (kind === "case-studies") {
    return {
      challenge: String(form.get("challenge") ?? "").trim(),
      outcome: String(form.get("outcome") ?? "").trim(),
    };
  }

  if (kind === "training-programs") {
    const duration = String(form.get("durationMinutes") ?? "").trim();

    return {
      audience: String(form.get("audience") ?? "").trim(),
      durationMinutes: duration ? Number(duration) : undefined,
    };
  }

  if (kind === "services") {
    return {
      category: form.get("category"),
    };
  }

  if (kind === "technologies") {
    return {
      application: form.get("application"),
    };
  }

  if (kind === "market-access") {
    return {
      modules: form
        .getAll("module")
        .map((value, index) =>
          String(value).trim()
            ? modules[index][0] + " - " + String(value).trim()
            : "",
        )
        .filter(Boolean),
    };
  }

  if (kind !== "packages") {
    throw new Error("Unsupported content type");
  }

  const price = form.get("price");

  return {
    tier: form.get("tier"),
    features: String(form.get("features")).split("\n").filter(Boolean),
    included: form.getAll("included").map((value) => {
      const [programId, key] = String(value).split("/");

      return {
        programId,
        key,
      };
    }),
    price: price
      ? {
          minorUnits: Number(price),
          currency: form.get("currency"),
        }
      : undefined,
  };
}
