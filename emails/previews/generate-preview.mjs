import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { virtualOfficeInvitationFixture } from "../fixtures/virtual-office-invitation.fixture.mjs";
import { renderVirtualOfficeInvitation } from "../templates/virtual-office-invitation.mjs";

const previewDirectory = dirname(fileURLToPath(import.meta.url));
const screenshotDirectory = join(previewDirectory, "screenshots");
const { html, text } = renderVirtualOfficeInvitation(
  virtualOfficeInvitationFixture,
  {
    logoSrc: "../../assets/kallisto-logo.png",
    invitationImageSrc: "../../assets/virtual-office-invitation-hero.jpg",
    socialIconSources: {
      instagram: "../../assets/social-instagram.png",
      facebook: "../../assets/social-facebook.png",
      linkedin: "../../assets/social-linkedin.png",
    },
    previewWebFontHref:
      "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:ital,wght@0,300..800;1,400..700&family=Caveat:wght@400..600&display=swap",
  },
);

await mkdir(screenshotDirectory, { recursive: true });
await Promise.all([
  writeFile(
    join(previewDirectory, "virtual-office-invitation-preview.html"),
    html,
    "utf8",
  ),
  writeFile(
    join(previewDirectory, "virtual-office-invitation-preview.txt"),
    `${text}\n`,
    "utf8",
  ),
]);

console.log(
  "Generated emails/previews/virtual-office-invitation-preview.html and .txt",
);
