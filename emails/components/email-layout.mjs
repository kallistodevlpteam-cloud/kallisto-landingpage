import { EMAIL_FONT_STACK, EMAIL_TOKENS } from "./brand-tokens.mjs";

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function assertInvitationUrl(value) {
  if (!value) {
    throw new TypeError("invitationUrl is required.");
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError("invitationUrl must be a valid absolute URL.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new TypeError("invitationUrl must use http or https.");
  }

  return parsed;
}

export function emailLayout({ preheader, content, previewWebFontHref }) {
  const hiddenPreheader = escapeHtml(preheader);
  const previewFontLink = previewWebFontHref
    ? `\n  <!-- Preview-only font loader. Production email output omits external fonts. -->\n  <link rel="stylesheet" href="${escapeHtml(previewWebFontHref)}">`
    : "";

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
${previewFontLink}
  <!--[if mso]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <title>Kallisto Virtual Office invitation</title>
  <style>
    html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
    table, td { border-collapse: collapse !important; }
    img { border: 0; line-height: 100%; outline: none; text-decoration: none; }
    a { color: inherit; }
    a:focus { outline: 2px solid ${EMAIL_TOKENS.accent}; outline-offset: 3px; }
    @media only screen and (max-width: 480px) {
      .outer-cell { padding: 16px !important; }
      .content-cell { padding: 28px 20px !important; }
      .email-card { width: 100% !important; }
      .button-table { width: 100% !important; }
      .button-link { display: block !important; width: 100% !important; min-width: 0 !important; box-sizing: border-box !important; padding-left: 16px !important; padding-right: 16px !important; }
      .headline { font-size: 29px !important; line-height: 34px !important; }
      .capability-item { display: block !important; width: 100% !important; box-sizing: border-box !important; padding: 4px 0 !important; text-align: left !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${EMAIL_TOKENS.background};color:${EMAIL_TOKENS.ink};font-family:${EMAIL_FONT_STACK};-webkit-font-smoothing:antialiased;">
  <div role="article" aria-roledescription="email" aria-label="Kallisto Virtual Office invitation" lang="en">
    <span style="display:none!important;visibility:hidden;mso-hide:all;opacity:0;color:transparent;height:0;width:0;max-height:0;max-width:0;overflow:hidden;">${hiddenPreheader}&#847;&zwnj;&nbsp;&#8199;&#65279;&#847;&zwnj;&nbsp;&#8199;&#65279;</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:${EMAIL_TOKENS.background};">
      <tr>
        <td class="outer-cell" align="center" style="padding:24px;">
          <!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
          <table role="presentation" class="email-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background-color:${EMAIL_TOKENS.container};border:1px solid ${EMAIL_TOKENS.line};border-radius:18px;overflow:hidden;">
            <tr>
              <td class="content-cell" style="padding:44px 48px;font-family:${EMAIL_FONT_STACK};">${content}</td>
            </tr>
          </table>
          <!--[if mso]></td></tr></table><![endif]-->
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}
