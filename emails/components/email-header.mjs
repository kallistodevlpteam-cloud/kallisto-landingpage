import { EMAIL_TOKENS } from "./brand-tokens.mjs";
import { escapeHtml } from "./email-layout.mjs";

export function emailHeader({ logoSrc }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
  <tr>
    <td style="padding:0;">
      <img src="${escapeHtml(logoSrc)}" width="116" alt="Kallisto" style="display:block;width:116px;max-width:100%;height:auto;color:${EMAIL_TOKENS.ink};font-size:20px;font-weight:700;">
    </td>
  </tr>
</table>`;
}
