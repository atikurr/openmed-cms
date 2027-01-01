import { z } from "zod";

import {
  email,
  phone,
  formInput,
} from "./forms.js";

import { text } from "../shared/persistence.js";

export const CONTACT_FORM_SLUG = "website-contact";

export const CONTACT_FORM_VERSION = 1;

export const CONTACT_NOTICE_VERSION = 1;

export const contactServices = [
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

export const contactCountries = [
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

export const CONTACT_INQUIRY_NOTICE =
  "I agree that OpenMed Solutions may use my submitted contact information to respond to this business inquiry. I will not submit sensitive patient or medical information.";

export const CONTACT_SUCCESS_MESSAGE =
  "Thank you. Your business inquiry has been received.";

function fieldId(position: number): string {
  return (
    "10000000-0000-4000-8000-" +
    String(position).padStart(12, "0")
  );
}

/* =========================================================
   FIXED WEBSITE CONTACT FORM
========================================================= */

export const contactFormDefinition = formInput.parse({
  name: "Website Contact Form",

  slug: CONTACT_FORM_SLUG,

  category: "general_contact",

  fields: [
    {
      fieldId: fieldId(1),
      name: "contact_name",
      label: "Your Name",
      type: "text",
      required: true,
      position: 1,
      maxLength: 120,
    },
    {
      fieldId: fieldId(2),
      name: "organization",
      label: "Company Name",
      type: "text",
      required: false,
      position: 2,
      maxLength: 160,
    },
    {
      fieldId: fieldId(3),
      name: "email",
      label: "Business Email",
      type: "email",
      required: true,
      position: 3,
    },
    {
      fieldId: fieldId(4),
      name: "phone",
      label: "Phone Number",
      type: "phone",
      required: false,
      position: 4,
    },
    {
      fieldId: fieldId(5),
      name: "country",
      label: "Country",
      type: "select",
      required: false,
      position: 5,
      options: contactCountries,
    },
    {
      fieldId: fieldId(6),
      name: "service",
      label: "Interested Service",
      type: "select",
      required: true,
      position: 6,
      options: contactServices,
    },
    {
      fieldId: fieldId(7),
      name: "message",
      label: "Your Message",
      type: "textarea",
      required: true,
      position: 7,
      maxLength: 1500,
    },
  ],

  consent: {
    noticeVersion: CONTACT_NOTICE_VERSION,
    inquiryText: CONTACT_INQUIRY_NOTICE,
  },

  successMessage: CONTACT_SUCCESS_MESSAGE,
});

export const contactAnswers = z.strictObject({
  contact_name: text(120),

  organization: text(160).optional(),

  email,

  phone: phone.optional(),

  country: z
    .enum(contactCountries.map((country) => country.value))
    .optional(),

  service: z.enum(
    contactServices.map((service) => service.value),
  ),

  message: text(1500),
});

export const contactSubmission = z.strictObject({
  formVersion: z.literal(CONTACT_FORM_VERSION),

  noticeVersion: z.literal(CONTACT_NOTICE_VERSION),

  inquiry: z.literal(true),

  marketing: z.literal(false).optional(),

  answers: contactAnswers,
});

export type ContactSubmission = z.output<
  typeof contactSubmission
>;