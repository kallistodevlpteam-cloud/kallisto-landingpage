import { EMAIL_TOKENS } from "./brand-tokens.mjs";
import { escapeHtml } from "./email-layout.mjs";

/**
 * @param {{ src: string, alt: string }} props
 * @returns {string}
 */
export function emailImage({ src, alt }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
  <tr>
    <td style="padding:16px 0 0;">
      <img class="invitation-image" src="${escapeHtml(src)}" width="464" alt="${escapeHtml(alt)}" style="display:block;width:100%;max-width:464px;height:auto;border:1px solid ${EMAIL_TOKENS.line};border-radius:14px;background-color:${EMAIL_TOKENS.card};">
    </td>
  </tr>
</table>`;
}
