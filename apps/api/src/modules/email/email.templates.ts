
import { env } from "../../config/env.js";

import {
  validToken,
} from "../auth/auth.tokens.js";

import type {
  EmailMessage,
} from "./email.service.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type VerificationEmailInput = Readonly<{
  recipient: string;
  displayName: string;
  token: string;
  requestId: string;
}>;

export function verificationEmail(
  input: VerificationEmailInput,
): EmailMessage {
  if (
    env.NODE_ENV !== "production" ||
    !validToken(input.token)
  ) {
    throw new Error(
      "Invalid email verification request",
    );
  }

  const name = escapeHtml(input.displayName);
  const token = escapeHtml(input.token);

  const subject =
    "Verify your OpenMed administrator account";

  const text = [
    `Hello ${input.displayName},`,
    "",
    "Your OpenMed administrator account has been created.",
    "",
    "Your email verification token:",
    input.token,
    "",
    "This token expires in 15 minutes.",
    "",
    "Enter the token only in the authorized OpenMed setup terminal.",
    "Never share this token with anyone.",
    "",
    "If you did not expect this email, ignore it.",
    "",
    "OpenMed Solutions",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
  >
  <title>Email verification</title>
</head>
<body style="
  margin:0;
  padding:0;
  background-color:#f1f5f9;
  font-family:Arial,Helvetica,sans-serif;
  color:#1e293b;
">
  <table
    role="presentation"
    width="100%"
    cellspacing="0"
    cellpadding="0"
    style="background-color:#f1f5f9;"
  >
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          style="
            max-width:600px;
            background-color:#ffffff;
            border:1px solid #e2e8f0;
            border-radius:12px;
          "
        >
          <tr>
            <td style="
              padding:28px;
              background-color:#0f172a;
              color:#ffffff;
              border-radius:12px 12px 0 0;
            ">
              <h2 style="margin:0;font-size:24px;">
                OpenMed Solutions
              </h2>

              <p style="
                margin:8px 0 0;
                font-size:14px;
                color:#cbd5e1;
              ">
                Secure Account Management
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:28px;">
              <h1 style="
                margin:0 0 24px;
                font-size:24px;
                line-height:1.4;
              ">
                Verify your email address
              </h1>

              <p style="line-height:1.7;">
                Hello ${name},
              </p>

              <p style="line-height:1.7;">
                Your OpenMed administrator account
                has been created. Verify your email
                address to continue the secure
                account activation process.
              </p>

              <p style="font-weight:bold;">
                Your verification token
              </p>

              <div style="
                padding:20px;
                background-color:#f8fafc;
                border:1px solid #cbd5e1;
                border-radius:8px;
                font-family:monospace;
                font-size:16px;
                line-height:1.6;
                overflow-wrap:anywhere;
                word-break:break-all;
                text-align:center;
              ">
                ${token}
              </div>

              <p style="
                font-size:14px;
                color:#64748b;
                line-height:1.7;
              ">
                This token expires in 15 minutes.
                Enter it only in the authorized
                OpenMed setup terminal.
              </p>

              <div style="
                margin-top:24px;
                padding:16px;
                background-color:#fff7ed;
                border:1px solid #fed7aa;
                border-radius:8px;
                font-size:14px;
                line-height:1.7;
              ">
                <strong>Security notice:</strong>
                Never share your verification token,
                password, or recovery codes with anyone.
              </div>

              <p style="
                margin-top:24px;
                font-size:14px;
                color:#64748b;
                line-height:1.7;
              ">
                If you did not expect this email,
                you can safely ignore it.
              </p>
            </td>
          </tr>

          <tr>
            <td style="
              padding:24px;
              background-color:#f8fafc;
              border-top:1px solid #e2e8f0;
              border-radius:0 0 12px 12px;
              text-align:center;
              font-size:12px;
              color:#64748b;
              line-height:1.7;
            ">
              &copy; ${new Date().getUTCFullYear()}
              OpenMed Solutions.
              <br>
              All rights reserved.
              <br><br>
              This is an automated security email.
              Please do not reply.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    to: input.recipient,
    subject,
    html,
    text,
    idempotencyKey:
      `email-verification/${input.requestId}`,
  };
}
