import { EMAIL_TOKENS } from "../components/brand-tokens.mjs";
import { emailButton } from "../components/email-button.mjs";
import { emailFooter } from "../components/email-footer.mjs";
import { emailHeader } from "../components/email-header.mjs";
import { emailImage } from "../components/email-image.mjs";
import {
  assertInvitationUrl,
  emailLayout,
  escapeHtml,
} from "../components/email-layout.mjs";
import { renderVirtualOfficeInvitationText } from "./virtual-office-invitation-text.mjs";

export const VIRTUAL_OFFICE_INVITATION_SUBJECT =
  "Your Kallisto Virtual Office invitation";

export const VIRTUAL_OFFICE_INVITATION_PREHEADER =
  "Set up your verified practice and manage enquiries, approvals and projects from one workspace.";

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
 * Rendering-only options stay separate from the public template props.
 * In production, attach assets/kallisto-logo.png with Content-ID kallisto-logo.
 * @typedef {Object} VirtualOfficeInvitationRenderOptions
 * @property {string} [logoSrc]
 * @property {string} [invitationImageSrc]
 * @property {string} [invitationImageAlt]
 * @property {{ instagram?: string, facebook?: string, linkedin?: string }} [socialIconSources]
 * @property {string} [legalBaseUrl]
 * @property {string} [previewWebFontHref]
 */

function renderInvitationInformation({ invitedByName, expiryDays }) {
  const rows = [
    invitedByName ? ["Invited by", invitedByName] : null,
    ["Access valid", `${expiryDays} days`],
  ].filter(Boolean);

  return rows
    .map(
      ([label, value], index) => `<tr>
  <td width="38%" valign="top" style="width:38%;padding:12px 14px 12px 16px;${index < rows.length - 1 ? `border-bottom:1px solid ${EMAIL_TOKENS.line};` : ""}color:${EMAIL_TOKENS.muted};font-size:13px;line-height:20px;">${escapeHtml(label)}</td>
  <td valign="top" style="padding:12px 16px 12px 8px;${index < rows.length - 1 ? `border-bottom:1px solid ${EMAIL_TOKENS.line};` : ""}color:${EMAIL_TOKENS.ink};font-size:14px;line-height:20px;font-weight:650;">${escapeHtml(value)}</td>
</tr>`,
    )
    .join("");
}

/**
 * @param {VirtualOfficeInvitationProps} props
 * @param {VirtualOfficeInvitationRenderOptions} [options]
 * @returns {{ subject: string, preheader: string, html: string, text: string }}
 */
export function renderVirtualOfficeInvitation(props, options = {}) {
  const invitation = assertInvitationUrl(props.invitationUrl);
  const expiryDays = props.expiryDays ?? 7;

  if (!Number.isInteger(expiryDays) || expiryDays < 1) {
    throw new TypeError("expiryDays must be a positive whole number.");
  }

  const recipientName = props.recipientName?.trim();
  const practiceName = props.practiceName?.trim();
  const invitedByName = props.invitedByName?.trim();
  const supportEmail = props.supportEmail?.trim();
  const greeting = recipientName
    ? `Hello ${escapeHtml(recipientName)},`
    : "Hello,";
  const logoSrc = options.logoSrc ?? "cid:kallisto-logo";
  const invitationImageSrc =
    options.invitationImageSrc ?? "cid:kallisto-invitation-image";
  const invitationImageAlt =
    options.invitationImageAlt ??
    "A virtual office workspace above the clouds";
  const legalBaseUrl = options.legalBaseUrl
    ? assertInvitationUrl(options.legalBaseUrl).origin
    : invitation.origin;

  const practiceParagraph = practiceName
    ? `<p style="margin:12px 0 0;color:${EMAIL_TOKENS.ink};font-size:15px;line-height:23px;font-weight:650;">Your workspace is ready.</p>`
    : "";
  const helpParagraph = supportEmail
    ? `Questions about setting up your workspace? Reply to this email or contact <a href="mailto:${escapeHtml(supportEmail)}" style="color:${EMAIL_TOKENS.ink};font-weight:650;text-decoration:underline;text-decoration-color:${EMAIL_TOKENS.line};text-underline-offset:3px;">${escapeHtml(supportEmail)}</a>.`
    : "Questions about setting up your workspace? Reply to this email.";

  const content = `${emailHeader({ logoSrc })}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
  <tr>
    <td style="padding:32px 0 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td aria-hidden="true" width="14" style="width:14px;padding:0 8px 0 0;"><span style="display:block;width:6px;height:6px;border-radius:999px;background-color:${EMAIL_TOKENS.accent};font-size:0;line-height:0;">&nbsp;</span></td>
          <td style="color:${EMAIL_TOKENS.ink};font-size:11px;line-height:16px;font-weight:800;letter-spacing:0.12em;">PRIVATE INVITATION</td>
        </tr>
      </table>
      <p style="margin:16px 0 0;color:${EMAIL_TOKENS.muted};font-size:15px;line-height:23px;">${greeting}</p>
      ${emailImage({ src: invitationImageSrc, alt: invitationImageAlt })}
      <h1 class="headline" style="margin:18px 0 0;color:${EMAIL_TOKENS.ink};font-size:36px;line-height:40px;font-weight:750;letter-spacing:-0.025em;">A proper office for your practice.</h1>
      <p style="margin:14px 0 0;color:${EMAIL_TOKENS.muted};font-size:15px;line-height:23px;">You’re invited to set up your Kallisto Virtual Office, a verified workspace for managing your professional identity, enquiries, quotations, approvals and project records.</p>
      ${practiceParagraph}
    </td>
  </tr>
  <tr>
    <td align="left" style="padding:22px 0 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
        <tr><td align="left">${emailButton({ href: invitation.href, label: "Set up your Virtual Office →" })}</td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:28px 0 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${EMAIL_TOKENS.card};border:1px solid ${EMAIL_TOKENS.line};border-radius:14px;overflow:hidden;">
        ${renderInvitationInformation({ invitedByName, expiryDays })}
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:18px 0 0;">
      <table role="presentation" class="capabilities-table" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
        <tr>
          <td class="capability-item" width="31%" valign="top" style="width:31%;padding:0 8px 0 0;color:${EMAIL_TOKENS.success};font-size:13px;line-height:20px;font-weight:650;white-space:nowrap;"><span aria-hidden="true">✓</span>&nbsp; Verified practice</td>
          <td class="capability-item" width="39%" valign="top" style="width:39%;padding:0 8px;color:${EMAIL_TOKENS.success};font-size:13px;line-height:20px;font-weight:650;white-space:nowrap;"><span aria-hidden="true">✓</span>&nbsp; Structured enquiries</td>
          <td class="capability-item" width="30%" valign="top" style="width:30%;padding:0 0 0 8px;color:${EMAIL_TOKENS.success};font-size:13px;line-height:20px;font-weight:650;white-space:nowrap;"><span aria-hidden="true">✓</span>&nbsp; Project records</td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:24px 0 0;">
      <p style="margin:0;color:${EMAIL_TOKENS.muted};font-size:15px;line-height:23px;">${helpParagraph}</p>
    </td>
  </tr>
</table>
${emailFooter({
  legalBaseUrl,
  supportEmail,
  socialIconSources: options.socialIconSources,
})}`;

  return {
    subject: VIRTUAL_OFFICE_INVITATION_SUBJECT,
    preheader: VIRTUAL_OFFICE_INVITATION_PREHEADER,
    html: emailLayout({
      preheader: VIRTUAL_OFFICE_INVITATION_PREHEADER,
      content,
      previewWebFontHref: options.previewWebFontHref,
    }),
    text: renderVirtualOfficeInvitationText({ ...props, expiryDays }),
  };
}
