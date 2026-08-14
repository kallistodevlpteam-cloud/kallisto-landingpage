import { EMAIL_FONT_STACK, EMAIL_TOKENS } from "./brand-tokens.mjs";
import { escapeHtml } from "./email-layout.mjs";

export function emailButton({ href, label }) {
  const safeHref = escapeHtml(href);
  const safeLabel = escapeHtml(label);

  return `<table role="presentation" class="button-table" align="left" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
  <tr>
    <td align="center" style="border-radius:999px;background-color:${EMAIL_TOKENS.ink};">
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeHref}" style="height:48px;v-text-anchor:middle;width:252px;" arcsize="50%" strokecolor="${EMAIL_TOKENS.ink}" fillcolor="${EMAIL_TOKENS.ink}">
        <w:anchorlock/>
        <center style="color:#FFFFFF;font-family:'Hanken Grotesk',Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;">${safeLabel}</center>
      </v:roundrect>
      <![endif]-->
      <!--[if !mso]><!-->
      <a class="button-link" href="${safeHref}" target="_blank" style="display:inline-block;min-width:252px;min-height:48px;box-sizing:border-box;border-radius:999px;background-color:${EMAIL_TOKENS.ink};color:#FFFFFF;font-family:${EMAIL_FONT_STACK};font-size:15px;font-weight:700;line-height:48px;text-align:center;text-decoration:none;padding:0 24px;-webkit-text-size-adjust:none;">${safeLabel}</a>
      <!--<![endif]-->
    </td>
  </tr>
</table>`;
}
