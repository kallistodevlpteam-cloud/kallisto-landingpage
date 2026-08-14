import { assertInvitationUrl } from "../components/email-layout.mjs";
import { KALLISTO_SOCIAL_URLS } from "../components/email-social-links.mjs";

/**
 * @typedef {Object} VirtualOfficeInvitationProps
 * @property {string} [recipientName]
 * @property {string} [practiceName]
 * @property {string} invitationUrl
 * @property {number} [expiryDays]
 * @property {string} [invitedByName]
 * @property {string} [supportEmail]
 */

/**
 * @param {VirtualOfficeInvitationProps} props
 * @returns {string}
 */
export function renderVirtualOfficeInvitationText(props) {
  const invitation = assertInvitationUrl(props.invitationUrl);
  const expiryDays = props.expiryDays ?? 7;

  if (!Number.isInteger(expiryDays) || expiryDays < 1) {
    throw new TypeError("expiryDays must be a positive whole number.");
  }

  const greeting = props.recipientName?.trim()
    ? `Hello ${props.recipientName.trim()},`
    : "Hello,";
  const practiceLine = props.practiceName?.trim()
    ? "\nYour workspace is ready.\n"
    : "";
  const invitedByLine = props.invitedByName?.trim()
    ? `\nInvited by ${props.invitedByName.trim()} through Kallisto.\n`
    : "";
  const helpLine = props.supportEmail?.trim()
    ? `Need help getting started? Reply to this email or contact ${props.supportEmail.trim()}.`
    : "Need help getting started? Reply to this email.";
  const legalBaseUrl = invitation.origin;

  return `VIRTUAL OFFICE INVITATION

${greeting}

Your practice deserves a proper office.

You’ve been invited to create your Kallisto Virtual Office, a verified workspace where your practice, enquiries, quotations, approvals and project records stay connected.
${practiceLine}
Create your Virtual Office:
${invitation.href}

One workspace. From enquiry to delivery.

1. Present your practice properly
Create a verified professional identity clients can trust.

2. Turn enquiries into organised work
Capture requirements, prepare quotations and move approved work into projects.

3. Keep every decision on record
Manage drawings, documents, approvals and project updates from one shared workspace.

This invitation will remain active for ${expiryDays} days.
${invitedByLine}
${helpLine}

Kallisto Innovations Private Limited
Built for better construction practices.

Instagram: ${KALLISTO_SOCIAL_URLS.instagram}
Facebook: ${KALLISTO_SOCIAL_URLS.facebook}
LinkedIn: ${KALLISTO_SOCIAL_URLS.linkedin}

Privacy: ${new URL("/privacy", legalBaseUrl).href}
Terms: ${new URL("/terms", legalBaseUrl).href}
Contact: ${props.supportEmail?.trim() ? `mailto:${props.supportEmail.trim()}` : new URL("/contact", legalBaseUrl).href}`;
}
