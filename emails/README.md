# Kallisto Virtual Office invitation email

This directory contains a dependency-free, table-based invitation email for Gmail, Outlook and Apple Mail. It does not send email or connect to any production service.

## Render a local preview

From the repository root:

```powershell
node emails/previews/generate-preview.mjs
python -m http.server 8000 --bind 127.0.0.1
```

Open:

```text
http://127.0.0.1:8000/emails/previews/virtual-office-invitation-preview.html
```

The generated plain-text fallback is next to the HTML preview as `virtual-office-invitation-preview.txt`.

The preview loads the same Hanken Grotesk variable font stylesheet used by the landing page. The reusable production email output does not load an external web font: it declares Hanken Grotesk first and retains the system stack as a fallback for Gmail and Outlook clients that remove or do not support custom fonts.

## Use the template

```js
import { renderVirtualOfficeInvitation } from "./emails/templates/virtual-office-invitation.mjs";

const email = renderVirtualOfficeInvitation({
  recipientName: "Ananya Menon",
  practiceName: "Studio Fieldline",
  invitationUrl: invitation.url,
  expiryDays: 7,
  invitedByName: "Arjun Varkey",
  supportEmail: "admin@kallisto.in",
});

// email.subject
// email.preheader
// email.html
// email.text
```

`invitationUrl` is required, must be absolute, and must use HTTP or HTTPS. By default, the privacy, terms and contact web-link origins are derived from this URL so the template does not hard-code a production host. A sender may pass `{ legalBaseUrl: "https://…" }` as the renderer’s second argument when those pages live on a different host; this stays separate from the invitation props.

The HTML renderer uses Content-ID references for every production email image. When production sending is implemented later, attach `assets/kallisto-logo.png` as `kallisto-logo`, `assets/virtual-office-invitation-hero.jpg` as `kallisto-invitation-image`, and the three social assets as `kallisto-social-instagram`, `kallisto-social-facebook` and `kallisto-social-linkedin`. The preview passes local relative paths as rendering-only options; these options are not part of the invitation props.

## Run focused checks

```powershell
node --test emails/tests/virtual-office-invitation.test.mjs
```

The preview generator and tests use only Node.js built-ins. No package installation is required.
