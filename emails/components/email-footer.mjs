import { EMAIL_TOKENS } from "./brand-tokens.mjs";
import { escapeHtml } from "./email-layout.mjs";
import { emailSocialLinks } from "./email-social-links.mjs";

export function emailFooter({ legalBaseUrl, supportEmail, socialIconSources }) {
  const privacyUrl = escapeHtml(new URL("/privacy", legalBaseUrl).href);
  const termsUrl = escapeHtml(new URL("/terms", legalBaseUrl).href);
  const contactUrl = supportEmail
    ? `mailto:${escapeHtml(supportEmail)}`
    : escapeHtml(new URL("/contact", legalBaseUrl).href);

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
  <tr>
    <td align="left" style="padding:24px 0 0;">
      <p style="margin:0;color:${EMAIL_TOKENS.muted};font-size:13px;line-height:19px;font-weight:650;">Kallisto Innovations Private Limited</p>
      <p style="margin:4px 0 0;color:${EMAIL_TOKENS.muted};font-size:12px;line-height:18px;">Built for better construction practices.</p>
      ${emailSocialLinks({ iconSources: socialIconSources })}
      <p style="margin:12px 0 0;color:${EMAIL_TOKENS.muted};font-size:12px;line-height:18px;"><a href="${privacyUrl}" target="_blank" style="color:${EMAIL_TOKENS.muted};text-decoration:underline;text-decoration-color:${EMAIL_TOKENS.line};text-underline-offset:3px;">Privacy</a><span aria-hidden="true"> &middot; </span><a href="${termsUrl}" target="_blank" style="color:${EMAIL_TOKENS.muted};text-decoration:underline;text-decoration-color:${EMAIL_TOKENS.line};text-underline-offset:3px;">Terms</a><span aria-hidden="true"> &middot; </span><a href="${contactUrl}" target="_blank" style="color:${EMAIL_TOKENS.muted};text-decoration:underline;text-decoration-color:${EMAIL_TOKENS.line};text-underline-offset:3px;">Contact</a></p>
    </td>
  </tr>
</table>`;
}
