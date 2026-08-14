import { escapeHtml } from "./email-layout.mjs";

export const KALLISTO_SOCIAL_URLS = Object.freeze({
  instagram:
    "https://www.instagram.com/kallistoinnovations?igsh=MTRyZnQ3a3ZpeWxmaA==&igsi=MTRyZnQ3a3ZpeWxmaA==",
  facebook: "https://www.facebook.com/share/1AUn46FBSo/",
  linkedin:
    "https://www.linkedin.com/company/kallisto-innovations-pvt-ltd/",
});

const SOCIAL_LINKS = Object.freeze([
  {
    key: "instagram",
    label: "Instagram",
    url: KALLISTO_SOCIAL_URLS.instagram,
  },
  {
    key: "facebook",
    label: "Facebook",
    url: KALLISTO_SOCIAL_URLS.facebook,
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    url: KALLISTO_SOCIAL_URLS.linkedin,
  },
]);

const DEFAULT_ICON_SOURCES = Object.freeze({
  instagram: "cid:kallisto-social-instagram",
  facebook: "cid:kallisto-social-facebook",
  linkedin: "cid:kallisto-social-linkedin",
});

export function emailSocialLinks({ iconSources = {} } = {}) {
  const links = SOCIAL_LINKS.map(
    ({ key, label, url }) => `<td style="padding:0 8px 0 0;">
  <a class="social-link" href="${escapeHtml(url)}" target="_blank" aria-label="${label}" title="${label}" style="display:block;width:28px;height:28px;text-decoration:none;">
    <img class="social-icon" src="${escapeHtml(iconSources[key] ?? DEFAULT_ICON_SOURCES[key])}" width="28" height="28" alt="" role="presentation" style="display:block;width:28px;height:28px;border:0;outline:none;text-decoration:none;">
  </a>
</td>`,
  ).join("");

  return `<table role="presentation" aria-label="Kallisto social media" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0;">
  <tr>${links}</tr>
</table>`;
}
