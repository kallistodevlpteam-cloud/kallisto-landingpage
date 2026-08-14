import assert from "node:assert/strict";
import test from "node:test";

import { EMAIL_TOKENS } from "../components/brand-tokens.mjs";
import { KALLISTO_SOCIAL_URLS } from "../components/email-social-links.mjs";
import {
  renderVirtualOfficeInvitation,
  VIRTUAL_OFFICE_INVITATION_PREHEADER,
  VIRTUAL_OFFICE_INVITATION_SUBJECT,
} from "../templates/virtual-office-invitation.mjs";

const minimumProps = {
  invitationUrl: "https://preview.kallisto.example/invitations/test-token",
};

function relativeLuminance(hex) {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) =>
      channel <= 0.03928
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    );

  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(foreground, background) {
  const lighter = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );
  const darker = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );

  return (lighter + 0.05) / (darker + 0.05);
}

test("exposes the required metadata and default expiry", () => {
  const result = renderVirtualOfficeInvitation(minimumProps);

  assert.equal(
    VIRTUAL_OFFICE_INVITATION_SUBJECT,
    "Your Kallisto Virtual Office invitation",
  );
  assert.equal(
    VIRTUAL_OFFICE_INVITATION_PREHEADER,
    "Set up your verified practice and manage enquiries, approvals and projects from one workspace.",
  );
  assert.match(result.html, /Hello,/);
  assert.match(result.html, /Access valid/);
  assert.match(result.html, />7 days</);
  assert.match(result.html, /cid:kallisto-logo/);
  assert.match(result.html, /cid:kallisto-invitation-image/);
  assert.match(
    result.html,
    /alt="A virtual office workspace above the clouds"/,
  );
  assert.doesNotMatch(result.html, />Workspace</);
  assert.doesNotMatch(result.html, />Invited by</);
});

test("renders all optional invitation details and exact CTA URL", () => {
  const props = {
    ...minimumProps,
    recipientName: "Ananya Menon",
    practiceName: "Studio Fieldline",
    expiryDays: 10,
    invitedByName: "Arjun Varkey",
    supportEmail: "admin@kallisto.in",
  };
  const result = renderVirtualOfficeInvitation(props);

  assert.match(result.html, /Hello Ananya Menon,/);
  assert.match(result.html, /Your workspace is ready\./);
  assert.doesNotMatch(result.html, /workspace for Studio Fieldline/);
  assert.match(result.text, /Your workspace is ready\./);
  assert.doesNotMatch(result.html, />Workspace</);
  assert.match(result.html, />10 days</);
  assert.match(result.html, />Invited by</);
  assert.match(result.html, />Arjun Varkey</);
  assert.match(result.html, /admin@kallisto\.in/);
  assert.ok(result.html.includes(props.invitationUrl));
  assert.ok(result.text.includes(props.invitationUrl));
  assert.match(result.text, /Virtual Office, a verified workspace/);
  assert.doesNotMatch(result.text, /Virtual Office—a verified workspace/);
});

test("uses the compact Kallisto hierarchy without exposing the token", () => {
  const { html } = renderVirtualOfficeInvitation(minimumProps);
  const visibleMarkup = html.replace(/\s(?:href|src)="[^"]*"/g, "");

  assert.match(html, /PRIVATE INVITATION/);
  assert.match(html, /A proper office for your practice\./);
  assert.match(html, /Virtual Office, a verified workspace/);
  assert.doesNotMatch(html, /Virtual Office—a verified workspace/);
  assert.match(html, /Set up your Virtual Office →/);
  assert.doesNotMatch(html, /Open the invitation in your browser/);
  assert.match(html, /Verified practice/);
  assert.match(html, /Structured enquiries/);
  assert.match(html, /Project records/);
  assert.match(html, new RegExp(`color:${EMAIL_TOKENS.success}`));
  assert.match(html, /white-space:nowrap/);
  assert.match(html, /max-width:560px/);
  assert.match(html, /padding:44px 48px/);
  assert.doesNotMatch(visibleMarkup, /test-token/);
  assert.doesNotMatch(html, />0[123]</);
  assert.doesNotMatch(html, /One workspace\. From enquiry to delivery/);
  assert.doesNotMatch(html, /Present your practice properly/);

  const greetingPosition = html.indexOf("Hello,");
  const imagePosition = html.indexOf("cid:kallisto-invitation-image");
  const headlinePosition = html.indexOf("A proper office for your practice.");
  assert.ok(greetingPosition < imagePosition);
  assert.ok(imagePosition < headlinePosition);
});

test("keeps the email client-safe and free of external font dependencies", () => {
  const { html } = renderVirtualOfficeInvitation(minimumProps);

  assert.doesNotMatch(html, /fonts\.googleapis\.com/i);
  assert.doesNotMatch(html, /linear-gradient|radial-gradient/i);
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /<v:roundrect/);
  assert.match(html, /@media only screen and \(max-width: 480px\)/);
  assert.match(html, /alt="Kallisto"/);
  assert.match(html, /font-family:'Hanken Grotesk'/);
  assert.doesNotMatch(html, /#8F8C84/i);
  assert.ok(contrastRatio(EMAIL_TOKENS.ink, "#FFFFFF") >= 4.5);
  assert.ok(contrastRatio(EMAIL_TOKENS.muted, "#FFFFFF") >= 4.5);
  assert.ok(contrastRatio(EMAIL_TOKENS.accent, "#FFFFFF") >= 4.5);
  assert.ok(contrastRatio(EMAIL_TOKENS.success, "#FFFFFF") >= 4.5);
});

test("links to Kallisto social accounts in HTML and plain text", () => {
  const { html, text } = renderVirtualOfficeInvitation(minimumProps);

  assert.equal((html.match(/class="social-link"/g) ?? []).length, 3);
  assert.equal((html.match(/class="social-icon"/g) ?? []).length, 3);
  assert.match(html, /aria-label="Instagram"/);
  assert.match(html, /aria-label="Facebook"/);
  assert.match(html, /aria-label="LinkedIn"/);
  assert.match(html, /cid:kallisto-social-instagram/);
  assert.match(html, /cid:kallisto-social-facebook/);
  assert.match(html, /cid:kallisto-social-linkedin/);

  for (const url of Object.values(KALLISTO_SOCIAL_URLS)) {
    assert.ok(html.includes(url.replaceAll("&", "&amp;")));
    assert.ok(text.includes(url));
  }
});

test("loads the landing-page font only when explicitly rendering a preview", () => {
  const { html } = renderVirtualOfficeInvitation(minimumProps, {
    previewWebFontHref:
      "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@300..800&display=swap",
  });

  assert.match(html, /fonts\.googleapis\.com/);
  assert.match(html, /Hanken\+Grotesk/);
});

test("rejects unsafe or incomplete invitation URLs", () => {
  assert.throws(
    () => renderVirtualOfficeInvitation({ invitationUrl: "javascript:alert(1)" }),
    /http or https/,
  );
  assert.throws(
    () => renderVirtualOfficeInvitation({ invitationUrl: "" }),
    /required/,
  );
  assert.throws(
    () => renderVirtualOfficeInvitation({ ...minimumProps, expiryDays: 0 }),
    /positive whole number/,
  );
});

test("allows a separate legal host without adding it to invitation props", () => {
  const { html } = renderVirtualOfficeInvitation(minimumProps, {
    legalBaseUrl: "https://www.kallisto.example/legal-root",
  });

  assert.match(html, /https:\/\/www\.kallisto\.example\/privacy/);
  assert.match(html, /https:\/\/www\.kallisto\.example\/terms/);
  assert.ok(html.includes(minimumProps.invitationUrl));
});

test("escapes personalised values", () => {
  const { html } = renderVirtualOfficeInvitation({
    ...minimumProps,
    recipientName: "<Ananya>",
    invitedByName: "Field & Form",
  });

  assert.match(html, /Hello &lt;Ananya&gt;,/);
  assert.match(html, /Field &amp; Form/);
  assert.doesNotMatch(html, /Hello <Ananya>,/);
});
