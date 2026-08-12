// ============================================================================
// Kallisto CMS — data-service layer.
//
// This module is the ONLY place that touches storage. Every screen in
// Kallisto Admin.dc.html calls the functions on `CMSData` below and never
// reads localStorage directly. Today `_persist`/`_load` implement a local
// prototype adapter (localStorage); to go to production, replace the bodies
// of `_load`/`_persist` (and the few functions marked PRODUCTION SWAP POINT)
// with calls to Firebase / Supabase / a headless CMS / a custom API — no
// screen code needs to change because they only ever see this file's API.
//
// This is a prototype persistence adapter, not a production database.
// ============================================================================

const STORE_KEY = 'kallisto_cms_store_v4';

let _cache = null;

function uid(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);
}
function nowIso() { return new Date().toISOString(); }
function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

function slugify(s) {
  return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';
}
function wordCount(html) {
  const text = String(html || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
  return text.trim().split(/\s+/).filter(Boolean).length;
}
function readingTime(html) { return Math.max(1, Math.round(wordCount(html) / 200)); }

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
function timeAgo(iso) {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.round(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' hr ago';
  const d = Math.round(h / 24);
  if (d < 30) return d + ' day' + (d === 1 ? '' : 's') + ' ago';
  return fmtDate(iso);
}

// ---------------------------------------------------------------------------
// Section "kinds" — the approved layout library. Every page section picks a
// kind; the kind decides which renderer + which fields + which approved
// layout/background variants are available. This is what keeps section
// editing from becoming an unrestricted CSS/HTML editor.
// ---------------------------------------------------------------------------
const KIND_META = {
  navbar: { renderType: 'chrome', label: 'Navbar', locked: true, group: 'Global content → Navigation' },
  footer: { renderType: 'chrome', label: 'Footer', locked: true, group: 'Global content → Footer' },
  contactPanel: { renderType: 'chrome', label: 'Contact details', locked: true, group: 'Global content → Contact & social' },
  articleGrid: { renderType: 'chrome', label: 'Article grid', locked: true, group: null, info: 'Lists all Published articles automatically, newest first. Nothing to configure here.' },
  hero: { renderType: 'hero', label: 'Hero', imageGuidance: 'Wide desktop image, minimum 1600px wide, light tones. Keep the centre clear for the headline. Crops narrower on mobile.', layoutOptions: ['Centered', 'Left-aligned'], backgroundOptions: ['Default', 'Card (subtle)', 'Ink (dark)'] },
  logoStrip: { renderType: 'logoStrip', label: 'Trust logo strip', imageGuidance: 'Transparent PNG or SVG works best, shown ~22px tall and greyscaled. Falls back to a text wordmark if no logo is uploaded.' },
  testimonial: { renderType: 'testimonial', label: 'Testimonial' },
  cardGrid: { renderType: 'cardGrid', label: 'Card grid', layoutOptions: ['3 columns', '2 columns', 'List'], backgroundOptions: ['Default', 'Card (subtle)'] },
  mediaCopy: { renderType: 'mediaCopy', label: 'Media + copy', imageGuidance: 'Editorial photo, roughly 2.2:1 landscape.', layoutOptions: ['Media right', 'Media left', 'Panel (no media)'], backgroundOptions: ['Default', 'Card (subtle)'] },
  faq: { renderType: 'faq', label: 'FAQ' },
  steps: { renderType: 'steps', label: 'Steps' }
};

// ---------------------------------------------------------------------------
// Seed content — mirrors the real copy already live on the public site so
// the CMS demonstrates editing real structure, not placeholder lorem ipsum.
// ---------------------------------------------------------------------------
function sec(kind, overrides) {
  return Object.assign({ id: uid('sec'), kind, order: 0, visible: true, fields: {} }, overrides || {});
}

function homepageSections() {
  return [
    sec('navbar', { order: 0, fields: { summary: '5 links · CTA “Join early access”' } }),
    sec('hero', { order: 1, fields: {
      eyebrow: 'Kallisto Virtual Office', heading: 'Run your practice from one intelligent workspace',
      body: 'A connected virtual office for architects, engineers, designers and construction teams.',
      ctaLabel: 'Join early access', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office', secondaryCtaLabel: '', secondaryCtaHref: '',
      image: { mediaId: 'm_hero', alt: 'Architectural drawings and project materials arranged around a white workspace' }, layoutVariant: 'Centered', background: 'Default'
    } }),
    sec('logoStrip', { order: 2, fields: {
      caption: 'Built with architects, engineers & construction teams',
      logos: ['LATERITE', 'Form & Ferro', 'GRIDLINE', 'Sthira', 'MALANAD', 'anvaya', 'KMC ENGINEERS', 'Kanira'].map((name) => ({ name, mediaId: null }))
    } }),
    sec('testimonial', { order: 3, fields: {
      quote: 'Kallisto gave our studio one address for everything — enquiries, drawings and approvals in a single office.',
      attribution: 'Devika Menon, Principal Architect at Laterite Studio', rating: 5
    } }),
    sec('cardGrid', { order: 4, fields: {
      eyebrow: 'Who is this for?', heading: 'One virtual office that works harder for your practice', layoutVariant: '3 columns', background: 'Default',
      items: [
        { title: 'Architects', body: 'Present your studio, run design stages and keep client approvals moving from one office.', tag: 'blue' },
        { title: 'Interior Designers', body: 'Share portfolios, manage selections and estimates, and coordinate site work with clients.', tag: 'pink' },
        { title: 'Engineers', body: 'Issue drawings, track review cycles and keep site queries against the right project record.', tag: 'purple' },
        { title: 'Construction Companies', body: 'Run execution, teams and site documentation with one operating surface across projects.', tag: 'mint' },
        { title: 'Design & Build Firms', body: 'Carry projects from concept to handover without switching tools between stages.', tag: 'amber' },
        { title: 'Project Consultants', body: 'Give owners structured reporting, approvals and visibility across every stakeholder.', tag: 'blue' }
      ]
    } }),
    sec('cardGrid', { order: 5, fields: {
      heading: 'A practice shouldn’t run on scattered chats and spreadsheets', layoutVariant: '3 columns', background: 'Default',
      items: [
        { title: 'Scattered', body: 'Your projects live across chats, drives and notebooks — enquiries, drawings and decisions sit in ten places and belong to no one.', tag: 'blue' },
        { title: 'Manual', body: 'Quotations and follow-ups are retyped every time — spreadsheets and forwarded PDFs stand in for a system of record.', tag: 'pink' },
        { title: 'Invisible', body: 'Your work is excellent but hard to see — there’s no verified public identity that turns referrals into structured enquiries.', tag: 'purple' }
      ]
    } }),
    sec('cardGrid', { order: 6, fields: {
      heading: 'One workspace. Every project detail.', body: 'Kallisto puts identity and operations in one place. Present a verified office, then run every enquiry, document and milestone behind it.',
      ctaLabel: 'Join early access', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office', layoutVariant: '3 columns', background: 'Default',
      items: [
        { title: 'Client approvals in one thread', body: '', tag: 'blue' },
        { title: 'Documents & drawings, versioned', body: '', tag: 'pink' },
        { title: 'Quotations that become milestones', body: '', tag: 'mint' },
        { title: 'Project tracking without spreadsheets', body: '', tag: 'amber' },
        { title: 'Team roles and permissions', body: '', tag: 'purple' },
        { title: 'A verified public profile', body: '', tag: 'mint' }
      ]
    } }),
    sec('mediaCopy', { order: 7, fields: {
      heading: 'Present a verified office, not a forwarded phone number',
      body: 'First impressions decide enquiries. Your Virtual Office gives clients a verified public profile with your work, services and credentials — a permanent address for your practice that referrals can trust.',
      quote: 'Clients used to reach us through forwarded numbers. Now they find a proper office.', attribution: 'Arjun Varkey, Partner at Form & Ferro',
      image: { mediaId: null, alt: '' }, layoutVariant: 'Media right', background: 'Default'
    } }),
    sec('mediaCopy', { order: 8, fields: {
      heading: 'Every drawing, decision and approval on one record',
      body: 'No more hunting through chat history. Drawings stay versioned, approvals are logged against the project, and site queries land where the whole team can resolve them.',
      quote: 'Every drawing issue and approval is on one record. Site queries stopped getting lost.', attribution: 'Rahul Krishnan, Project Lead at Malanad',
      image: { mediaId: null, alt: '' }, layoutVariant: 'Media right', background: 'Default'
    } }),
    sec('mediaCopy', { order: 9, fields: {
      heading: 'Quotations that turn into tracked milestones',
      body: 'Stop retyping the same estimate. Send a structured quotation, get it accepted, and watch it become project milestones your client and team both see — on site, from a phone.',
      quote: 'Quotations, revisions and milestones finally live in the same place as the project.', attribution: 'Fathima Rasheed, Interior Designer at Nira',
      image: { mediaId: null, alt: '' }, layoutVariant: 'Media right', background: 'Default'
    } }),
    sec('mediaCopy', { order: 10, fields: {
      heading: 'Gentle nudges keep clients and reviews moving',
      body: 'Nobody enjoys chasing approvals. Your office follows up on pending reviews, selections and payments with polite, professional reminders — so you can stay focused on the work.',
      quote: 'The office follows up so I don’t have to. Reviews come back on time now.', attribution: 'Joseph Kurian, Consultant at Gridline',
      image: { mediaId: null, alt: '' }, layoutVariant: 'Media right', background: 'Default'
    } }),
    sec('mediaCopy', { order: 11, fields: {
      eyebrow: 'Meet clients where they reply', heading: 'Updates and approvals reach clients on WhatsApp and email',
      body: 'Send updates, review requests and reminders where your clients already respond. Every reply lands back on the project record — nothing lives only in someone’s phone.',
      image: { mediaId: null, alt: '' }, layoutVariant: 'Panel (no media)', background: 'Card (subtle)'
    } }),
    sec('cardGrid', { order: 12, fields: {
      layoutVariant: '2 columns', background: 'Default',
      items: [
        { title: 'Verified identities', body: 'Every Virtual Office is checked against business and professional records before it carries the verified mark.', tag: 'blue' },
        { title: 'Role-based access', body: 'Owners decide what employees, partners and clients can see and do on every project — one company, one office, many accounts.', tag: 'purple' }
      ]
    } }),
    sec('hero', { order: 13, fields: {
      eyebrow: 'Early access', heading: 'Build better projects from one virtual office',
      body: 'Set up your office, verify your practice and start receiving structured enquiries.',
      ctaLabel: 'Get early access', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office', image: { mediaId: null, alt: '' }, layoutVariant: 'Centered', background: 'Default'
    } }),
    sec('faq', { order: 14, fields: {
      heading: 'FAQs', items: [
        { q: 'What is a Kallisto Virtual Office?', a: 'A verified public profile for your practice, with an operations workspace behind it for enquiries, projects and documents.' },
        { q: 'Do I need to be verified to join early access?', a: 'No — you can create your office immediately. Verification adds a badge to your public profile once your details are confirmed.' },
        { q: 'Can my whole team use one office?', a: 'Yes. Invite teammates and set roles and permissions so everyone sees only what they need.' },
        { q: 'What happens to my data if I stop using Kallisto?', a: 'You can export or delete your practice data at any time by contacting us.' },
        { q: 'Which regions is Kallisto available in?', a: 'We’re focused on India during early access, starting with architecture, engineering and construction teams.' }
      ]
    } }),
    sec('footer', { order: 15, fields: { summary: '4 link columns · hello@kallisto.in · Kerala, India' } })
  ];
}

function pageSeed(id, title, route, sections, opts) {
  opts = opts || {};
  const draft = { sections, seo: {
    title: opts.seoTitle || title + ' — Kallisto Virtual Office', metaDescription: opts.metaDescription || '',
    canonicalUrl: route, ogTitle: '', ogDescription: '', socialImage: null, index: true, follow: true, schemaType: opts.schemaType || 'WebPage'
  } };
  const published = opts.neverPublished ? null : deepClone(draft);
  return {
    id, title, route, sections: draft.sections, seo: draft.seo,
    publishedSnapshot: published,
    createdAt: opts.createdAt || nowIso(), updatedAt: opts.updatedAt || nowIso(),
    publishedAt: published ? (opts.publishedAt || nowIso()) : null,
    editedBy: opts.editedBy || 'Ansel Fernandes'
  };
}

function seedPages() {
  return [
    pageSeed('home', 'Homepage', '/', homepageSections(), { seoTitle: 'Kallisto — Run your practice from one intelligent workspace', metaDescription: 'A connected virtual office for architects, engineers, designers and construction teams.', schemaType: 'Organization' }),
    pageSeed('how', 'How it works', '/how-it-works', [
      sec('hero', { order: 0, fields: { eyebrow: 'How it works', heading: 'Set up your professional office in minutes', body: 'From first sign-in to a verified public office receiving structured enquiries — here is the whole journey.', ctaLabel: '', ctaHref: '', layoutVariant: 'Centered', background: 'Default' } }),
      sec('mediaCopy', { order: 1, fields: { heading: 'What is a Virtual Office?', body: 'A permanent digital identity with a workspace behind it. Your public page presents the practice; behind it, enquiries, projects, documents, quotations and your team run in one organised place.', image: { mediaId: null, alt: '' }, layoutVariant: 'Panel (no media)', background: 'Default' } }),
      sec('steps', { order: 2, fields: { heading: 'The journey', items: [
        { title: 'Join the waitlist', body: 'Set your practice identity, location and professional details.', mediaId: null },
        { title: 'Add professional information', body: 'Credentials, services and the work that represents you.', mediaId: null },
        { title: 'Publish a verified profile', body: 'Go live with a public office clients and partners can trust.', mediaId: null },
        { title: 'Receive structured enquiries', body: 'New enquiries arrive as records, not forwarded messages.', mediaId: null },
        { title: 'Manage opportunities', body: 'Quotations, milestones and approvals from the same office.', mediaId: null }
      ] } }),
      sec('hero', { order: 3, fields: { heading: 'Ready to open your office?', body: 'Five minutes of setup. Everything saves as you go.', ctaLabel: 'Join the waitlist', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office', layoutVariant: 'Centered', background: 'Default' } })
    ], { seoTitle: 'How it works — Kallisto Virtual Office', metaDescription: 'From first sign-in to a verified public office receiving structured enquiries — here is the whole journey.' }),
    pageSeed('features', 'Features', '/features', [
      sec('hero', { order: 0, fields: { eyebrow: 'Features', heading: 'Everything your practice needs to work professionally', body: 'One system underneath — identity in front, operations behind.', layoutVariant: 'Centered', background: 'Default' } }),
      sec('cardGrid', { order: 1, fields: { heading: 'Feature groups', layoutVariant: '3 columns', background: 'Default', items: [
        { title: 'A verified public profile', body: 'Present credentials clients can trust.', tag: 'blue' },
        { title: 'Portfolio & services', body: 'Showcase past work alongside what you offer.', tag: 'blue' },
        { title: 'A permanent office address', body: 'One link, not a forwarded number.', tag: 'blue' },
        { title: 'Structured enquiries', body: 'Every enquiry lands as a record, not a text.', tag: 'mint' },
        { title: 'Quotations & milestones', body: 'Estimates that become tracked project stages.', tag: 'mint' },
        { title: 'Documents & drawings', body: 'Version control built into every upload.', tag: 'mint' },
        { title: 'Team roles & permissions', body: 'Control what employees and partners can see.', tag: 'purple' },
        { title: 'Client approvals', body: 'One thread per decision, not a chat backlog.', tag: 'purple' },
        { title: 'WhatsApp & email updates', body: 'Reach clients where they already reply.', tag: 'purple' },
        { title: 'Partner Network visibility', body: 'Get discovered by other verified practices.', tag: 'amber' },
        { title: 'Reminders that follow up', body: 'Gentle nudges keep reviews moving.', tag: 'amber' },
        { title: 'Reporting for owners', body: 'Structured visibility across every stakeholder.', tag: 'amber' }
      ] } }),
      sec('mediaCopy', { order: 2, fields: { body: 'The office, portfolio and workspace share one record — nothing is retyped between them.', image: { mediaId: null, alt: '' }, layoutVariant: 'Panel (no media)', background: 'Default' } }),
      sec('hero', { order: 3, fields: { heading: 'See it working for your kind of practice', ctaLabel: 'Who it’s for', ctaHref: '#/who-its-for', layoutVariant: 'Centered', background: 'Default' } })
    ], { seoTitle: 'Features — Kallisto Virtual Office', metaDescription: 'One system underneath — identity in front, operations behind.' }),
    pageSeed('who', 'Who it’s for', '/who-its-for', [
      sec('hero', { order: 0, fields: { heading: 'One workspace for every kind of practice', body: 'Nine kinds of practice, one operating surface — shaped to how each one actually works.', layoutVariant: 'Centered', background: 'Default' } }),
      sec('cardGrid', { order: 1, fields: { layoutVariant: '3 columns', background: 'Default', items: [
        { title: 'Architects', body: 'Present your studio, run design stages and keep approvals moving.', tag: 'blue' },
        { title: 'Interior Designers', body: 'Share portfolios, manage selections and estimates in one place.', tag: 'pink' },
        { title: 'Civil Engineers', body: 'Issue drawings, track review cycles and manage site queries.', tag: 'purple' },
        { title: 'Structural Engineers', body: 'Keep calculations, revisions and approvals attached to the right project.', tag: 'purple' },
        { title: 'Construction Companies', body: 'Run execution, crews and site documentation across every project.', tag: 'mint' },
        { title: 'Design & Build Firms', body: 'Carry projects from concept to handover without switching tools.', tag: 'amber' },
        { title: 'Project Management Consultants', body: 'Give owners structured reporting and visibility across stakeholders.', tag: 'blue' },
        { title: 'Turnkey Contractors', body: 'Track quotations, milestones and vendors from a single office.', tag: 'pink' },
        { title: 'Builders', body: 'Keep clients updated and site records organised without spreadsheets.', tag: 'mint' }
      ] } }),
      sec('hero', { order: 2, fields: { heading: 'Ready to see your practice represented properly?', ctaLabel: 'Join early access', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office', layoutVariant: 'Centered', background: 'Default' } })
    ], { seoTitle: 'Who it’s for — Kallisto Virtual Office', metaDescription: 'Nine kinds of construction practice, one operating surface — shaped to how each one actually works.' }),
    pageSeed('pricing', 'Pricing', '/pricing', [
      sec('hero', { order: 0, fields: { heading: 'Choose the office that fits', body: 'Founder pricing locks in during early access — plans below are still being finalised.', layoutVariant: 'Centered', background: 'Default' } }),
      sec('cardGrid', { order: 1, fields: { heading: 'Plans', layoutVariant: '3 columns', background: 'Default', items: [
        { title: 'Solo', body: 'For individual practitioners. Early access — pricing TBA.', tag: 'blue' },
        { title: 'Studio', body: 'For growing studios and teams. Early access — pricing TBA.', tag: 'purple' },
        { title: 'Enterprise', body: 'For multi-office firms. Early access — pricing TBA.', tag: 'mint' }
      ] } }),
      sec('faq', { order: 2, fields: { heading: 'Pricing questions', items: [
        { q: 'Is pricing available yet?', a: 'We’re finalising plans during early access — everyone who joins now locks in founder pricing.' },
        { q: 'Can I switch plans later?', a: 'Yes, you’ll be able to change plans at any time from your office settings.' },
        { q: 'Is there a free trial?', a: 'Early access itself is free while we build out the full plan structure.' }
      ] } }),
      sec('hero', { order: 3, fields: { heading: 'Start free during early access', ctaLabel: 'Get early access', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office', layoutVariant: 'Centered', background: 'Default' } })
    ], { seoTitle: 'Pricing — Kallisto Virtual Office', metaDescription: 'Founder pricing during early access — plans for solo practitioners, studios and multi-office firms.' }),
    pageSeed('about', 'About', '/about', [
      sec('hero', { order: 0, fields: { eyebrow: 'About Kallisto', heading: 'Building the operating layer for construction practices', body: 'Kallisto started with a simple observation: practices run on scattered chats, spreadsheets and forwarded PDFs. We’re building the verified, connected alternative.', layoutVariant: 'Centered', background: 'Default' } }),
      sec('cardGrid', { order: 1, fields: { heading: 'What we believe', layoutVariant: '3 columns', background: 'Default', items: [
        { title: 'Verified by default', body: 'Every public office is checked before it carries the verified mark — trust isn’t a paid add-on.', tag: 'blue' },
        { title: 'Built with practitioners', body: 'Every feature is shaped with architects, engineers and construction teams already running practices.', tag: 'mint' },
        { title: 'One record, not ten tools', body: 'Identity, enquiries, documents and delivery live on a single, shared record.', tag: 'purple' }
      ] } }),
      sec('cardGrid', { order: 2, fields: { heading: 'Team', layoutVariant: 'List', background: 'Card (subtle)', items: [
        { title: 'Add your team', body: 'Add photos, names and roles for your founders and leadership team.', tag: 'blue' }
      ] } }),
      sec('hero', { order: 3, fields: { heading: 'Want to work with us?', ctaLabel: 'Contact us', ctaHref: '#/contact', layoutVariant: 'Centered', background: 'Default' } })
    ], { seoTitle: 'About — Kallisto Virtual Office', metaDescription: 'Kallisto is building the verified, connected operating layer for construction practices.', neverPublished: true, updatedAt: nowIso(), createdAt: nowIso() }),
    pageSeed('contact', 'Contact', '/contact', [
      sec('hero', { order: 0, fields: { heading: 'Talk to the Kallisto team', body: 'Questions about early access, verification or the Partner Network — we read everything.', layoutVariant: 'Centered', background: 'Default' } }),
      sec('contactPanel', { order: 1, fields: { summary: 'hello@kallisto.in · Kerala, India' } })
    ], { seoTitle: 'Contact — Kallisto Virtual Office', metaDescription: 'Questions about early access, verification or the Partner Network — get in touch with the Kallisto team.' }),
    pageSeed('blog', 'Blog index', '/blog', [
      sec('hero', { order: 0, fields: { heading: 'Notes for the modern construction practice', body: 'Field guides, product notes and operating advice for architects, engineers and construction teams.', layoutVariant: 'Centered', background: 'Default' } }),
      sec('articleGrid', { order: 1, fields: {} })
    ], { seoTitle: 'Blog — Kallisto Virtual Office', metaDescription: 'Field guides, product notes and operating advice for architects, engineers and construction teams.' })
  ];
}

function seedCategories() {
  return ['Practice Management', 'Architecture', 'Construction', 'Business Operations', 'Digital Transformation', 'Project Delivery', 'Kallisto Updates'].map((name) => ({
    id: uid('cat'), name, slug: slugify(name), description: '', seo: { title: '', metaDescription: '' }, archived: false
  }));
}

function seedAuthors() {
  return [{ id: 'auth_house', name: 'Kallisto Team', role: 'Editorial', bio: 'The house byline for Kallisto product notes and field guides.', avatarMediaId: null, social: {}, slug: 'kallisto-team', active: true }];
}

function art(slug, cat, title, excerpt, body, status, extra) {
  extra = extra || {};
  const catObj = seedCategories().find((c) => c.name === cat);
  return {
    id: uid('art'), title, slug, excerpt, body, authorId: 'auth_house', categoryId: null, categoryName: cat, tags: extra.tags || [],
    coverImageId: null, coverUrl: extra.coverUrl || ('assets/' + slug + '.png'), coverAlt: extra.coverAlt !== undefined ? extra.coverAlt : '',
    status: status, scheduledAt: extra.scheduledAt || null, publishedAt: extra.publishedAt || null,
    createdAt: extra.createdAt || nowIso(), updatedAt: extra.updatedAt || nowIso(), editedBy: 'Ansel Fernandes',
    publishedSnapshot: null,
    seo: Object.assign({
      title: extra.seoTitle !== undefined ? extra.seoTitle : title, metaDescription: extra.metaDescription !== undefined ? extra.metaDescription : excerpt,
      canonicalUrl: '/blog/' + slug, ogTitle: title, ogDescription: excerpt, ogImage: null, socialImage: null,
      index: true, follow: true, articleSchema: true, authorSchema: true, breadcrumbSchema: true,
      relatedKeywords: [], internalLinks: [], redirectFromSlug: ''
    }, extra.seo || {}),
    relatedIds: []
  };
}

function seedArticles() {
  return [
    art('house-construction-cost-calculator', 'Business Operations', 'House Construction Cost Calculator: Build a Budget You Can Actually Use', 'A practical way to move from a rough per-square-foot guess to a scope-aware construction budget.', '<p>House Construction Cost Calculator: Build a Budget You Can Actually Use</p>\n<p>A practical way to move from a rough per-square-foot guess to a scope-aware construction budget.</p>\n<p><strong>Most people begin a home with one number: the cost per square foot. It is useful, but it is not a budget. A dependable estimate must also account for the site, structure, services, finishes, professional fees, approvals and the surprises that only appear after work starts.</strong></p>\n<p><em>Quick answer: Start with built-up area multiplied by a realistic local rate, then add project-specific allowances and a contingency. Treat the result as a planning range until drawings, specifications and a bill of quantities are ready.</em></p>\n<h2>What a house construction cost calculator should do</h2>\n<p>A good calculator does not pretend to know the final price from two inputs. Its job is to give you a transparent first estimate, show what is included, and make uncertainty visible. You should be able to change the built-up area, location, quality level and special requirements without losing track of how the total moved.</p>\n<p>The simplest formula is built-up area x construction rate. That is the base construction allowance, not necessarily the all-in project cost. Land, finance charges and loose furniture are usually excluded. Site development, compound walls, utility connections, consultant fees, approvals, interiors and taxes may also be outside a contractor\'s quoted rate unless the scope says otherwise.</p>\n<h2>Inputs that materially change the estimate</h2>\n<ul>\n<li>Built-up area, measured consistently. Carpet area, plinth area and saleable area are not interchangeable.</li>\n<li>City and site location, because labour availability, transport and local material rates differ.</li>\n<li>Soil and terrain. Sloping plots, weak soil, retaining walls, dewatering and difficult access can add substantial work.</li>\n<li>Structural system and number of floors. Longer spans, basements, cantilevers and complex roofs increase cost.</li>\n<li>Finish level. Flooring, doors, sanitaryware, lighting and joinery can move a project from standard to premium quickly.</li>\n<li>MEP scope: electrical capacity, plumbing, solar, air-conditioning, home automation, lifts and fire-safety systems.</li>\n<li>External works: driveway, drainage, landscaping, gates, boundary walls, wells, tanks and utility connections.</li>\n<li>Professional, approval, testing, insurance and documentation costs.</li>\n</ul>\n<h2>A calculation example</h2>\n<p>Illustrative example: For a 1,800 sq ft home using a provisional rate of Rs 2,500 per sq ft, the base allowance is Rs 45,00,000. If site and external works are Rs 5,00,000, professional and approval costs are Rs 3,00,000, and contingency is 8% of the defined construction scope, the planning budget is already well above the simple Rs 45 lakh headline.</p>\n<p>This example is deliberately not a quotation. The chosen rate may be too high or too low for your city, design and specification. Its value is that every assumption is visible. Replace the provisional numbers with local supplier rates, contractor quotes and consultant estimates as the design develops.</p>\n<h2>Allowances homeowners often miss</h2>\n<ul>\n<li>Demolition, clearing, temporary fencing, site office, water and power during construction.</li>\n<li>Soil testing, survey, structural design, authority fees and service deposits.</li>\n<li>Kitchen systems, wardrobes and fixed furniture if they are outside the civil contract.</li>\n<li>Rainwater management, sewage treatment, septic systems or non-standard utility work.</li>\n<li>Price escalation and procurement lead times for selected finishes or imported equipment.</li>\n<li>A controlled contingency - typically held by the owner, not silently absorbed into every item rate.</li>\n</ul>\n<h2>Move from a calculator to a construction cost estimator</h2>\n<p>Once the concept plan is stable, stop relying on one blended rate. Break the project into work packages: preliminaries, earthwork, structure, masonry, waterproofing, finishes, doors and windows, plumbing, electrical, HVAC, external works and specialist systems. Assign quantities, specifications and rates to each package. This becomes the foundation of a BOQ and lets competing builders price the same scope.</p>\n<p>The difference is important. A calculator answers, \'What budget range should I prepare for?\' An itemised estimate answers, \'What exactly are we paying for, in what quantity, at what assumed rate?\' The second question is what protects decisions during construction.</p>\n<h2>Common calculator mistakes</h2>\n<ul>\n<li>Using a social-media rate without checking what it includes.</li>\n<li>Multiplying carpet area by a rate intended for built-up area.</li>\n<li>Choosing a premium-looking design while budgeting for basic specifications.</li>\n<li>Ignoring external works because they sit outside the building footprint.</li>\n<li>Treating contingency as money available for upgrades rather than protection against uncertainty.</li>\n<li>Comparing two totals without comparing scope, brands, quantities, taxes and exclusions.</li>\n</ul>\n<h2>How to use the result</h2>\n<ol>\n<li>Set a maximum affordable project budget, including owner-held contingency.</li>\n<li>Ask the architect to test the brief and built-up area against that ceiling before detailed design.</li>\n<li>Convert the approved design into an itemised estimate and BOQ.</li>\n<li>Request like-for-like prices from verified builders or contractors.</li>\n<li>Track commitments, approved variations and actual payments against the same baseline.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>How accurate is a house construction cost calculator?</h3>\n<p>It is useful for early planning, not for a final contract value. Accuracy improves when the calculator uses local rates, a consistent area definition, a clear specification and explicit allowances for site work, services and contingency.</p>\n<h3>Does construction cost include the price of land?</h3>\n<p>Usually no. Land, registration, finance charges and loose furniture are generally separate unless a tool or quotation clearly includes them.</p>\n<h3>Should I calculate using carpet area or built-up area?</h3>\n<p>Use the area basis stated by the rate source. Most construction-rate discussions use built-up or plinth area. Mixing area definitions can create a major error.</p>\n<h3>What comes after the calculator?</h3>\n<p>Freeze the brief, develop drawings and specifications, prepare a BOQ, obtain comparable quotations, and create a cash-flow plan tied to milestones.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Use Kallisto to connect the early estimate with the people and documents that make it real: verified professionals, project-linked BOQs, comparable proposals, milestones, decisions and progress in one construction workspace.</em></p>', 'published', { publishedAt: '2026-08-01T09:00:00.000Z', createdAt: '2026-08-01T09:00:00.000Z', tags: ["Construction Cost Estimator", "House Construction Cost per Sq Ft", "Home Construction Budget Planning", "BOQ Template", "Turnkey Home Construction"], seoTitle: 'House Construction Cost Calculator: Build a Budget You Can Actually Use', metaDescription: 'A practical way to move from a rough per-square-foot guess to a scope-aware construction budget.', coverUrl: 'assets/house-construction-cost-calculator.webp' }),
    art('house-construction-cost-per-sq-ft', 'Business Operations', 'House Construction Cost per Sq Ft in India: What the Rate Really Includes', 'Indicative 2026 planning bands, the variables behind them, and the questions to ask before trusting a per-square-foot quote.', '<p>House Construction Cost per Sq Ft in India: What the Rate Really Includes</p>\n<p>Indicative 2026 planning bands, the variables behind them, and the questions to ask before trusting a per-square-foot quote.</p>\n<p><strong>Ask five builders for a per-square-foot rate and you may receive five different answers - even when everyone sounds confident. The problem is rarely arithmetic. It is scope. One rate may cover only the structure and basic finishes; another may include design, approvals, wardrobes, external works and taxes.</strong></p>\n<p>Planning range: For mainstream independent homes in India in 2026, published market guides commonly place construction broadly around Rs 1,700 to Rs 3,500+ per sq ft, with custom luxury work above that. Treat this only as an early planning band. City, site, specification, structure and exclusions determine the real number.</p>\n<h2>Why house construction cost per sq ft varies so much</h2>\n<p>A square foot of a simple rectangular house on a flat, accessible plot is not economically equal to a square foot of a cantilevered home on a slope. The same area can contain different quantities of concrete, steel, wall, glazing, bathrooms, services and built-in furniture. Rates also move with local labour, transport distance, material availability and contractor capacity.</p>\n<ul>\n<li>Economy or basic construction prioritises simple geometry, standard sizes and value-led finishes.</li>\n<li>Standard construction uses better-performing finishes, fittings and services without extensive custom work.</li>\n<li>Premium construction adds high-spec glazing, stone, joinery, specialist lighting, automation, complex structure or intensive detailing.</li>\n<li>Luxury construction is not a reliable fixed band; bespoke systems and imported finishes can move the rate dramatically.</li>\n</ul>\n<h2>Indicative India and Kerala benchmarks</h2>\n<p>As a broad 2026 India planning reference, current private guides commonly report about Rs 1,700 to Rs 2,200 per sq ft for basic-to-standard work and roughly Rs 2,300 to Rs 3,500+ for better specifications, complex designs or premium finishes. A Kerala-focused 2025 guide reported Rs 1,800-2,200 for basic, Rs 2,300-2,800 for standard and Rs 2,900-3,500+ for premium homes. These published numbers are not a substitute for local quotations.</p>\n<p>Government benchmarks such as CPWD Plinth Area Rates are useful for understanding formal cost references and adjustment logic, but they are not ready-made residential contractor quotes for every city. For a private house, use current local supplier rates, actual labour conditions and the project\'s drawings and specification.</p>\n<h2>What should be included in the rate?</h2>\n<p>Never accept \'all inclusive\' as a complete scope. Ask for a written inclusions schedule. At minimum, clarify whether the rate covers the following:</p>\n<ul>\n<li>Site preliminaries, temporary utilities, safety and supervision.</li>\n<li>Foundation and structure, including assumptions about soil and steel grade.</li>\n<li>Walling, plastering, waterproofing and roofing.</li>\n<li>Flooring, wall finishes, paint, doors, windows and hardware.</li>\n<li>Plumbing, sanitaryware, electrical points, panels, fixtures and testing.</li>\n<li>Kitchen, wardrobes, fixed furniture and appliances.</li>\n<li>Professional fees, drawings, authority fees and statutory approvals.</li>\n<li>External works, compound wall, gate, paving, drainage, landscaping and utility connections.</li>\n<li>Taxes, escalation, contractor overhead and profit.</li>\n</ul>\n<h2>The area definition can change the answer</h2>\n<p>Carpet area is the usable area inside rooms. Built-up or plinth area generally includes wall thickness and covered circulation. Super built-up area can include a share of common areas in multi-unit developments. If a builder quotes on built-up area while you calculate on carpet area, the apparent rate may look better but the total can be wrong. Put the measurement method in writing.</p>\n<h2>A 2,000 sq ft comparison</h2>\n<p>Illustration: At Rs 2,000 per sq ft, 2,000 sq ft gives a Rs 40 lakh base. At Rs 2,800, it becomes Rs 56 lakh. At Rs 3,500, it becomes Rs 70 lakh. None of these totals tells you whether the kitchen, external works, professional fees, approvals or contingency are included.</p>\n<p>The fastest way to make the rate useful is to attach a specification: structure, brands or performance standards, number of electrical points, sanitaryware allowance, flooring allowance, door and window system, waterproofing treatment and external works. Then prepare a BOQ so bidders price the same quantities.</p>\n<h2>How to compare per-square-foot quotes</h2>\n<ol>\n<li>Confirm that every builder is using the same drawing revision and area basis.</li>\n<li>Issue one written scope and specification to all bidders.</li>\n<li>Ask each bidder to state inclusions, exclusions, provisional sums and taxes.</li>\n<li>Compare key item rates and quantities, not only the grand total.</li>\n<li>Check payment milestones, escalation clauses, warranty and variation process.</li>\n<li>Verify completed projects, references, capacity and the people who will actually manage the site.</li>\n</ol>\n<h2>When the rate is useful - and when it is not</h2>\n<p>Use a per-square-foot rate for feasibility, area decisions and early funding discussions. Stop using it as the primary control once the design is developed. At that point, an itemised estimate, BOQ, programme and milestone cash flow are more useful than a single blended number.</p>\n<h2>Frequently asked questions</h2>\n<h3>What is the average house construction cost per sq ft in India in 2026?</h3>\n<p>A broad published planning band is roughly Rs 1,700 to Rs 3,500+ per sq ft for basic through premium independent homes. Actual prices vary by city, site, specification and scope, and custom luxury work can be higher.</p>\n<h3>Is Kerala more expensive for house construction?</h3>\n<p>Kerala can carry higher labour, transport, terrain, waterproofing and finish costs in some locations, but there is no single statewide rate. Obtain current quotes for the district and site.</p>\n<h3>Does the rate include architect fees and approvals?</h3>\n<p>Not automatically. Many contractor rates exclude design consultants, statutory fees, testing, utility deposits and external works. Ask for an inclusion schedule.</p>\n<h3>Is a lower per-square-foot rate always better?</h3>\n<p>No. A lower rate may use a different area basis, weaker specification, missing work or aggressive provisional allowances. Compare scope and life-cycle performance, not only the headline.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Compare builders on the same drawings, specification and project-linked BOQ. Kallisto helps bring verified professionals, proposals, documents, milestones and variations into one visible workflow instead of leaving the decision inside disconnected calls and spreadsheets.</em></p>', 'published', { publishedAt: '2026-08-05T09:00:00.000Z', createdAt: '2026-08-05T09:00:00.000Z', tags: ["House Construction Cost Calculator", "Construction Cost Estimator", "House Construction Services", "Home Construction Company", "Construction Company in Kerala"], seoTitle: 'House Construction Cost per Sq Ft in India: What the Rate Really Includes', metaDescription: 'Indicative 2026 planning bands, the variables behind them, and the questions to ask before trusting a per-square-foot quote.', coverUrl: 'assets/house-construction-cost-per-sq-ft.webp' }),
    art('construction-cost-estimator', 'Business Operations', 'Construction Cost Estimator: How to Build a Reliable Project Estimate', 'From rough-order estimates to an itemised BOQ, here is how construction estimates become more accurate as design decisions mature.', '<p>Construction Cost Estimator: How to Build a Reliable Project Estimate</p>\n<p>From rough-order estimates to an itemised BOQ, here is how construction estimates become more accurate as design decisions mature.</p>\n<p><strong>An estimate is not one document created once. It is a series of increasingly informed forecasts. At the first meeting, you may only know the site, approximate area and quality expectation. Before tender, you should know quantities, specifications, interfaces and most of the risks. The estimating method must change with that information.</strong></p>\n<p>Core principle: Estimate at the level of detail the design can honestly support. False precision early in a project is more dangerous than a transparent range.</p>\n<h2>Four levels of construction estimating</h2>\n<h3>1. Feasibility estimate</h3>\n<p>Use built-up area, comparable projects and a broad quality level to decide whether the brief is affordable. Include high-level allowances for site work, consultants, approvals and contingency. The output should be a range, not a single promise.</p>\n<h3>2. Elemental estimate</h3>\n<p>As concept drawings develop, split the total into elements such as substructure, frame, envelope, finishes, plumbing, electrical, external works and interiors. This helps the design team see where value is concentrated and test alternatives before details are fixed.</p>\n<h3>3. Detailed quantity estimate</h3>\n<p>Measure quantities from coordinated drawings. Link every item to a clear description, unit and specification. Apply current local rates for materials, labour, equipment, wastage, transport, overhead and profit. This becomes the basis for a BOQ and comparable tendering.</p>\n<h3>4. Control estimate</h3>\n<p>After award, lock an approved baseline. Track commitments, purchase orders, certified work, variations, pending decisions and forecast-at-completion against it. A construction cost estimator becomes a management system, not just a pre-construction calculation.</p>\n<h2>The information needed for a reliable estimate</h2>\n<ul>\n<li>Current architectural, structural and MEP drawings with revision control.</li>\n<li>Written specifications or performance requirements for every major system.</li>\n<li>A consistent measurement method and unit convention.</li>\n<li>Site survey, soil information, access constraints and temporary-work needs.</li>\n<li>Local supplier quotations and labour or subcontract rates with dates.</li>\n<li>Wastage, laps, leads, transport, taxes, testing, overhead and profit assumptions.</li>\n<li>Identified exclusions, provisional sums, design development allowances and contingency.</li>\n</ul>\n<h2>Build the rate instead of copying it</h2>\n<p>For major items, construct the rate from first principles. A concrete rate, for example, may include materials, batching or ready-mix supply, pumping, labour, plant, testing, wastage and contractor overhead. A tile rate includes the tile allowance, adhesive or mortar, cutting, laying, joints, skirting, wastage and sometimes surface preparation. A copied rate can hide a different specification.</p>\n<p>Government schedules such as CPWD DSR and Plinth Area Rates can provide structured references, but a private project still needs location and project adjustments. Market quotations should be time-stamped because steel, cement, finishes and specialist systems can change during a long design period.</p>\n<h2>Separate certainty from uncertainty</h2>\n<p>Do not bury unknowns inside every rate. Mark them. A provisional sum is an allowance for a scope that is expected but not sufficiently defined. Contingency is protection against residual uncertainty, not a substitute for incomplete design. An escalation allowance addresses price movement over time. These are different controls and should be visible.</p>\n<h2>Quality checks before sharing the estimate</h2>\n<ul>\n<li>Confirm that no drawing package or work section has been omitted.</li>\n<li>Check units, formulas and quantity take-off against representative drawings.</li>\n<li>Reconcile the detailed total with a benchmark per-square-foot range.</li>\n<li>Flag unusually high or low item rates and investigate the reason.</li>\n<li>Verify that provisional sums and owner-supplied items are not double counted.</li>\n<li>State the estimate date, drawing revision, validity and assumptions on the first page.</li>\n</ul>\n<h2>Turn the estimate into a decision tool</h2>\n<p>The best estimate supports choices. It should show what happens if area is reduced, a structural grid is simplified, a finish allowance changes or solar is added. It should also connect cost to programme and cash flow. When a design change is proposed, the team needs to see its budget and schedule effect before approval.</p>\n<ol>\n<li>Create and approve the baseline estimate.</li>\n<li>Assign every commitment and variation to the same cost structure.</li>\n<li>Require evidence and approval before moving a pending variation into the revised budget.</li>\n<li>Update forecast-at-completion regularly, not only the amount already paid.</li>\n<li>Keep drawings, decisions, quantities, quotations and approvals linked for auditability.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>What is the difference between a cost calculator and a construction cost estimator?</h3>\n<p>A calculator gives a fast planning range from limited inputs. A construction cost estimator uses project drawings, quantities, specifications and current rates to produce a more traceable forecast.</p>\n<h3>What is the most accurate estimating method?</h3>\n<p>A detailed quantity estimate based on coordinated drawings and local rates is usually more accurate than an area rate, provided the design is sufficiently complete and the scope is measured consistently.</p>\n<h3>Should contingency be added to every estimate?</h3>\n<p>Yes, when uncertainty remains, but the amount should reflect project maturity and risk. Keep contingency visible and controlled rather than hiding it in item rates.</p>\n<h3>How often should an estimate be updated?</h3>\n<p>At key design gates, before tender, after bid reconciliation, at contract award and regularly during delivery when commitments, variations or market conditions change.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto can connect drawings, quantity extraction, BOQs, proposals, approvals and live project cost control. The goal is not a prettier spreadsheet; it is a shared, auditable path from estimate to decision to payment.</em></p>', 'published', { publishedAt: '2026-08-08T09:00:00.000Z', createdAt: '2026-08-08T09:00:00.000Z', tags: ["House Construction Cost Calculator", "BOQ Template", "Construction Project Planning Guide", "Construction Resource Management", "Construction Project Tracking Software"], seoTitle: 'Construction Cost Estimator: How to Build a Reliable Project Estimate', metaDescription: 'From rough-order estimates to an itemised BOQ, here is how construction estimates become more accurate as design decisions mature.', coverUrl: 'assets/construction-cost-estimator.webp' }),
    art('best-house-design-ideas', 'Architecture', 'Best House Design Ideas for Indian Homes: Beautiful, Practical and Climate-Smart', 'Design ideas that improve daily life, daylight, ventilation, adaptability and construction value - not just the facade.', '<p>Best House Design Ideas for Indian Homes: Beautiful, Practical and Climate-Smart</p>\n<p>Design ideas that improve daily life, daylight, ventilation, adaptability and construction value - not just the facade.</p>\n<p><strong>The best house design ideas rarely begin with a dramatic facade. They begin with a morning: where the light enters, whether the kitchen is comfortable, where wet shoes go during the monsoon, how an elderly parent moves between rooms, and whether the home can change without being demolished.</strong></p>\n<p>Design test: A good idea should improve at least one of four things: comfort, function, resilience or long-term cost. If it only looks impressive in a render, question it.</p>\n<h2>1. Design around climate before style</h2>\n<p>Sun path, prevailing wind, rain, humidity, dust and surrounding buildings should shape the plan. In warm-humid regions, shaded openings, cross-ventilation, protected outdoor spaces and quick rainwater drainage often matter more than large exposed glass. In hotter, drier regions, thermal mass, courtyards and controlled openings can be valuable.</p>\n<h2>2. Use a courtyard with a purpose</h2>\n<p>A courtyard can bring light and air into a deep plan, create privacy and give the family a protected outdoor room. It also adds perimeter wall, waterproofing and drainage, so it should solve a real problem. A narrow light court may be enough; not every home needs a large central void.</p>\n<h2>3. Make circulation do more</h2>\n<p>Long corridors consume area without supporting daily life. Replace them with a landing that becomes a reading corner, a stair edge that becomes storage, or a family space that distributes rooms. Every square foot saved from circulation can improve a bedroom, utility or courtyard.</p>\n<h2>4. Create a service spine</h2>\n<p>Align bathrooms, kitchen, utility and vertical ducts where practical. Shorter plumbing runs reduce cost, leakage risk and maintenance complexity. Provide accessible inspection points. Concealing every service may look clean on day one but can make repairs destructive later.</p>\n<h2>5. Plan privacy in layers</h2>\n<p>A home can feel open without exposing everything. Use an entrance court, verandah, screen, change in level or carefully placed wall to create a transition from street to living space. Keep guest movement from cutting through private bedrooms. Place windows for light and air without creating direct views from neighbouring plots.</p>\n<h2>6. Build flexible rooms, not vague rooms</h2>\n<p>A flexible room needs dimensions, light, electrical points, storage and acoustic privacy that support more than one use. A ground-floor study can become an accessible bedroom; a family room can become a home office; two children\'s rooms can share a removable storage wall. Flexibility should be designed, not merely claimed.</p>\n<h2>7. Treat storage as architecture</h2>\n<p>Plan luggage, cleaning tools, pantry goods, linen, footwear, sports gear and seasonal items before deciding the final wall positions. Full-height storage on an internal wall can improve organisation and acoustic separation. A small dedicated store often saves more usable space than scattered cabinets.</p>\n<h2>8. Use daylight without creating heat and glare</h2>\n<p>Bigger windows are not automatically better. Size and position them for view, daylight, ventilation and orientation. External shading is usually more effective than trying to manage all solar gain with curtains. High-level openings, clerestories and reflected light can brighten privacy-sensitive areas.</p>\n<h2>9. Design for ageing and temporary disability</h2>\n<ul>\n<li>Provide at least one step-free route where the site allows.</li>\n<li>Keep a usable bedroom and bathroom on the entrance level.</li>\n<li>Allow adequate door widths and turning space in critical areas.</li>\n<li>Use slip-resistant flooring and avoid unnecessary level changes.</li>\n<li>Plan reinforcement for future grab bars and a location for a possible lift if the home is multi-storey.</li>\n</ul>\n<h2>10. Simplify the structure and spend on experience</h2>\n<p>A clear grid, aligned walls and fewer structural tricks can release budget for better windows, waterproofing, landscape, lighting and craftsmanship. Complexity should be intentional. A calm proportion, a shaded seat and a framed tree can be more memorable than a collection of expensive facade elements.</p>\n<h2>How to choose ideas for your own home</h2>\n<ol>\n<li>Write how your family uses the home across a normal weekday and weekend.</li>\n<li>Map site opportunities and constraints before collecting reference images.</li>\n<li>Rank needs into essential, valuable and optional.</li>\n<li>Ask the architect to present options with area, cost and climate implications.</li>\n<li>Test the plan with furniture, storage, movement, maintenance and future change.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>What are the best house design ideas for a small plot?</h3>\n<p>Prioritise an efficient structural grid, reduced corridors, vertical storage, carefully placed light courts, multi-use rooms and privacy through screens or level changes rather than wasted setbacks.</p>\n<h3>Is an open-plan house suitable for India?</h3>\n<p>It can be, but cooking patterns, acoustics, air-conditioning, privacy and multi-generational living matter. A partially open plan with sliding partitions may perform better.</p>\n<h3>How can I make a modern house feel timeless?</h3>\n<p>Use durable materials, good proportions, climate-responsive shading, simple detailing and a plan that supports real life. Avoid relying on short-lived facade trends.</p>\n<h3>Should I design the interior after construction starts?</h3>\n<p>No. Key furniture, kitchen, storage, lighting and service requirements should be coordinated during design. Late interior decisions often cause rework.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Discover architects and designers whose work fits your site, budget and way of living. Kallisto helps you compare verified professionals, share a clear requirement and carry approved design decisions into the project workspace.</em></p>', 'published', { publishedAt: '2026-08-12T09:00:00.000Z', createdAt: '2026-08-12T09:00:00.000Z', tags: ["Modern House Design", "House Design and Construction", "Residential Architects", "Architectural Design Services", "Interior Design Services"], seoTitle: 'Best House Design Ideas for Indian Homes: Beautiful, Practical and Climate-Smart', metaDescription: 'Design ideas that improve daily life, daylight, ventilation, adaptability and construction value - not just the facade.', coverUrl: 'assets/best-house-design-ideas.webp' }),
    art('how-to-build-a-house', 'Project Delivery', 'How to Build a House in India: A Step-by-Step Journey from Plot to Handover', 'The complete sequence of decisions, professionals, approvals, documents and quality checks behind a well-run home build.', '<p>How to Build a House in India: A Step-by-Step Journey from Plot to Handover</p>\n<p>The complete sequence of decisions, professionals, approvals, documents and quality checks behind a well-run home build.</p>\n<p><strong>Building a house is not one large decision. It is hundreds of linked decisions made over months: budget, brief, design, structure, approvals, contracts, materials, quality checks, payments and changes. The sequence matters. When decisions arrive late, the site pays through delay, rework or compromise.</strong></p>\n<p>The short version: Define affordability and needs first; verify the plot; appoint the right professionals; design and approve before construction; prepare a BOQ and programme; select a capable builder; control quality, changes and payments; commission and document the finished home.</p>\n<h2>Step 1: Set the real budget</h2>\n<p>Start with the maximum amount you can responsibly commit, not with the largest area you want. Separate land cost from design and construction. Add professional fees, approvals, testing, site development, external works, fixed interiors, utility connections, taxes, finance cost and an owner-held contingency. Build a cash-flow view so the timing of funds matches the programme.</p>\n<h2>Step 2: Verify the plot before designing</h2>\n<p>Confirm ownership documents and boundaries with appropriate legal and survey support. Understand access, levels, drainage, orientation, neighbouring conditions, utilities and applicable local development rules. Obtain a soil investigation when advised by the structural engineer. A beautiful plan based on incorrect site assumptions is expensive paper.</p>\n<h2>Step 3: Write a household brief</h2>\n<p>Describe people and routines, not only rooms. Who lives here now? Who may join later? Do you work from home? How often do guests stay? What needs privacy? What must be step-free? Include storage, vehicles, pets, utility work, cultural practices, outdoor use, maintenance preferences and future expansion.</p>\n<h2>Step 4: Appoint the core professional team</h2>\n<p>The architect coordinates the design intent and typically leads consultant integration. A structural engineer designs the load-bearing system. MEP consultants may be required depending on project complexity. Landscape, interior, quantity surveying and specialist consultants can add value when appointed at the right time. Verify professional registration, experience, scope, fee, deliverables and site involvement.</p>\n<h2>Step 5: Develop the design in stages</h2>\n<ol>\n<li>Concept design tests orientation, access, zoning, area and overall character.</li>\n<li>Schematic design develops plans, sections, elevations, structure and major systems.</li>\n<li>Design development resolves materials, openings, kitchens, bathrooms, services and key details.</li>\n<li>Construction documentation provides coordinated drawings, schedules and specifications for pricing and execution.</li>\n</ol>\n<p>Approve each stage against the brief, budget and programme. A rendering is not evidence that plumbing, waterproofing, structure and maintenance have been resolved.</p>\n<h2>Step 6: Obtain approvals</h2>\n<p>Approval requirements vary by state, municipality, plot and building type. Your local architect or qualified consultant should identify the correct authority process, required drawings, clearances and inspections. The National Building Code is a broad model reference; local development rules and sanctioned plans govern the specific site.</p>\n<h2>Step 7: Prepare the estimate, BOQ and programme</h2>\n<p>Measure the coordinated design, define specifications and prepare an itemised BOQ. Create a construction schedule that includes approvals, long-lead selections, procurement, testing and client decisions - not only physical work. Link the budget to milestones and cash flow.</p>\n<h2>Step 8: Choose the contract and builder</h2>\n<p>Decide whether you need a general contractor, labour contractor, turnkey builder or package-based arrangement. Issue the same information to shortlisted bidders. Compare scope, item rates, exclusions, team, programme, references, current workload, safety and quality systems. The cheapest total is not automatically the lowest project cost if it creates disputes or rework.</p>\n<h2>Step 9: Start construction with controls in place</h2>\n<ul>\n<li>Signed contract, approved drawings, BOQ, specification and programme.</li>\n<li>Named project contacts and a clear decision/escalation path.</li>\n<li>Drawing and document revision control.</li>\n<li>Material submittal, sample approval and inspection process.</li>\n<li>Site safety, housekeeping, testing and quality records.</li>\n<li>Measurement, certification, payment and variation procedure.</li>\n</ul>\n<h2>Step 10: Inspect the work at hold points</h2>\n<p>Some work becomes inaccessible after the next activity. Check reinforcement before concrete, waterproofing before covering, plumbing before closing shafts, electrical conduits before plaster, and wet-area slopes before finishes. Record observations with photographs, responsibility and closure date.</p>\n<h2>Step 11: Control changes</h2>\n<p>A change is not only a new drawing. It can alter quantities, procurement, completed work and the completion date. Require a written description, reason, cost effect, schedule effect and approval before execution where practical. Keep pending, approved and rejected variations separate.</p>\n<h2>Step 12: Commission and hand over</h2>\n<p>Test water systems, drainage, pumps, electrical protection, backup power, equipment, waterproofing and specialist installations. Complete a snag list, close defects and collect as-built drawings, warranties, manuals, test reports, approvals, keys and supplier contacts. Retain contract amounts only according to the agreed terms.</p>\n<h2>What makes the journey feel easier</h2>\n<p>The work becomes manageable when there is one current source for drawings, decisions, tasks, photos, costs and approvals. Homeowners do not need to become contractors; they need visibility, the right professional advice and a disciplined way to make decisions before the site is forced to guess.</p>\n<h2>Frequently asked questions</h2>\n<h3>How long does it take to build a house in India?</h3>\n<p>A conventional independent home often requires roughly 10-18 months for design, approvals and construction, but site, size, complexity, approvals, weather, funding and decision speed can move the timeline.</p>\n<h3>Who should I hire first?</h3>\n<p>Usually begin with an architect who can help verify the brief, site potential, approvals, consultants and design-to-budget process. Legal and survey verification of the land may be required even earlier.</p>\n<h3>Do I need a BOQ before choosing a contractor?</h3>\n<p>A detailed BOQ is strongly useful because it gives shortlisted bidders the same quantities and descriptions, exposes exclusions and improves variation control.</p>\n<h3>Can I start foundation work while design continues?</h3>\n<p>It is possible on some projects, but it increases coordination and change risk. Start only when the required approvals, structural design, interfaces, budget and responsibility are sufficiently resolved.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto is designed to keep the full home-building chain connected: requirements, verified professionals, drawings, BOQs, proposals, tasks, site evidence, milestones, payments and handover records around one project.</em></p>', 'published', { publishedAt: '2026-08-15T09:00:00.000Z', createdAt: '2026-08-15T09:00:00.000Z', tags: ["Home Building Guide", "Construction Checklist", "Construction Project Planning Guide", "How to Choose a Builder", "House Design and Construction"], seoTitle: 'How to Build a House in India: A Step-by-Step Journey from Plot to Handover', metaDescription: 'The complete sequence of decisions, professionals, approvals, documents and quality checks behind a well-run home build.', coverUrl: 'assets/how-to-build-a-house.webp' }),
    art('construction-project-planning-guide', 'Practice Management', 'Construction Project Planning Guide: Turn a Design into an Executable Project', 'A first-principles guide to scope, schedule, cost, procurement, quality, risk, communication and change control.', '<p>Construction Project Planning Guide: Turn a Design into an Executable Project</p>\n<p>A first-principles guide to scope, schedule, cost, procurement, quality, risk, communication and change control.</p>\n<p><strong>A construction plan is not a bar chart produced before mobilisation and forgotten on site. It is the operating model for the project: what must be delivered, who owns each decision, when information is needed, how work will be checked, and what happens when reality differs from the assumption.</strong></p>\n<p>Planning principle: Work backwards from a completed, usable building. Identify every physical result, approval, decision, drawing, procurement action and test required to reach it.</p>\n<h2>1. Start with a project definition</h2>\n<p>Before building a schedule, write a one-page project definition. State the objective, site, intended users, scope, target budget, target completion, quality expectations, major constraints, decision makers and success criteria. If the team cannot agree on this page, a detailed programme will only make the confusion look organised.</p>\n<h2>2. Convert scope into a work breakdown structure</h2>\n<p>Break the project into manageable packages that can be designed, priced, assigned and tracked. A residential project might include pre-construction, site setup, earthwork, substructure, superstructure, envelope, MEP rough-in, internal finishes, external works, commissioning and handover. Each package should have a clear output and owner.</p>\n<ul>\n<li>Keep scope packages aligned across drawings, BOQ, schedule, procurement and reporting.</li>\n<li>Separate owner-supplied items and specialist packages so responsibility is visible.</li>\n<li>Mark interfaces, such as waterproofing around plumbing penetrations or facade openings in the structure.</li>\n<li>Record exclusions explicitly; unspoken exclusions usually return as disputes.</li>\n</ul>\n<h2>3. Build the schedule around dependencies</h2>\n<p>Durations matter, but dependencies decide whether the schedule is believable. Waterproofing cannot be tested before it is applied. Joinery cannot be fabricated before measurements and finishes are approved. Equipment cannot be commissioned before power, water, drainage and controls are ready. Link activities through these real constraints.</p>\n<p>Add design releases, authority approvals, samples, client selections, purchase orders, manufacturing, delivery, testing and curing. A schedule containing only site labour activities will fail even when every crew performs well.</p>\n<h2>4. Connect cost to the same plan</h2>\n<p>Use the same work breakdown for the estimate, commitments and actual cost. Then link payment milestones and procurement dates to the schedule. This reveals when cash is required and whether late decisions will cause expensive acceleration or idle labour. Keep the original approved budget, approved revised budget and forecast-at-completion distinct.</p>\n<h2>5. Create a decision schedule</h2>\n<p>Many delays are client or design delays disguised as construction delays. List every major selection and approval - flooring, windows, sanitaryware, electrical fixtures, kitchen, facade, equipment - with the latest date the decision can be made without affecting procurement or installation. The deadline should be driven by lead time, not by when the site asks.</p>\n<h2>6. Plan procurement by lead time and risk</h2>\n<ul>\n<li>Identify long-lead, imported, custom-made and capacity-constrained items early.</li>\n<li>Define submittal, sample, technical approval, commercial approval and purchase-order dates.</li>\n<li>Check storage, access, lifting and protection before delivery.</li>\n<li>Track approved equivalents in case the preferred item becomes unavailable.</li>\n<li>Do not purchase early merely to show progress; procure against coordinated information and cash flow.</li>\n</ul>\n<h2>7. Define quality before inspection</h2>\n<p>Quality cannot be inspected into vague work. Set acceptance criteria in drawings, specifications, approved samples and method statements. Identify hold points for reinforcement, waterproofing, concealed services, pressure tests, electrical tests, mock-ups and commissioning. State who inspects, what evidence is kept and who can approve closure.</p>\n<h2>8. Make risks visible</h2>\n<p>Create a live risk register, not a ceremonial document. Describe the cause, possible event and impact. Assign an owner and response. Typical risks include approval delay, weak soil, monsoon exposure, design coordination, labour shortage, price escalation, neighbour restrictions, funding gaps and long-lead procurement.</p>\n<h2>9. Set the communication rhythm</h2>\n<p>The team needs fewer meetings with better inputs. A weekly coordination meeting can cover safety, completed work, the next three weeks, decisions due, RFIs, procurement, quality issues, cost changes and risks. Record actions with one owner and one due date. Store the current drawing and decision where the entire authorised team can find it.</p>\n<h2>10. Control changes without freezing progress</h2>\n<p>Changes are normal; undocumented changes are not. Capture the request, reason, drawings affected, cost, schedule effect and decision. If urgent work must proceed, record the authority and temporary limit. Pending variations should not silently become approved revised budget.</p>\n<h2>The minimum viable planning pack</h2>\n<ol>\n<li>Project definition and responsibility matrix.</li>\n<li>Work breakdown structure and scope register.</li>\n<li>Baseline programme with design, decisions and procurement.</li>\n<li>Budget, BOQ, cash flow and cost-control rules.</li>\n<li>Risk, RFI, submittal, procurement and change registers.</li>\n<li>Quality plan, inspection points and handover requirements.</li>\n<li>Weekly reporting format with evidence and next actions.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>What is the first step in construction project planning?</h3>\n<p>Define the project objective, scope, budget, completion target, constraints, decision makers and success criteria before developing detailed tasks.</p>\n<h3>What should a construction plan include?</h3>\n<p>At minimum: scope, responsibilities, schedule, budget, cash flow, procurement, quality, safety, risk, communication, approvals, change control and handover.</p>\n<h3>How detailed should the schedule be?</h3>\n<p>Detailed enough to show dependencies, handoffs, approvals and decisions, but not so fragmented that nobody updates it. Use a high-level master programme plus short look-ahead plans.</p>\n<h3>Can software fix poor project planning?</h3>\n<p>No. Software can make ownership, current information and exceptions visible, but the team must still define scope, logic, authority and operating rules.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Use Kallisto as the shared construction workspace around the plan: project scope, drawings, BOQ, tasks, RFIs, decisions, procurement, site evidence, costs and milestones connected instead of split across chat, email and spreadsheets.</em></p>', 'published', { publishedAt: '2026-08-19T09:00:00.000Z', createdAt: '2026-08-19T09:00:00.000Z', tags: ["Construction Project Management Software", "Construction Workflow Management", "Construction Project Planning Software", "Construction Collaboration Platform", "Digital Construction Workspace"], seoTitle: 'Construction Project Planning Guide: Turn a Design into an Executable Project', metaDescription: 'A first-principles guide to scope, schedule, cost, procurement, quality, risk, communication and change control.', coverUrl: 'assets/construction-project-planning-guide.webp' }),
    art('construction-timeline-template', 'Practice Management', 'Construction Timeline Template: Plan the Work, Decisions and Deliveries', 'A realistic residential construction timeline with phases, dependencies, decision gates and a structure your team can actually update.', '<p>Construction Timeline Template: Plan the Work, Decisions and Deliveries</p>\n<p>A realistic residential construction timeline with phases, dependencies, decision gates and a structure your team can actually update.</p>\n<p><strong>A useful construction timeline does more than list site activities. It tells the team what information must be ready, what depends on what, who owns the next decision and when a delay will reach the completion date.</strong></p>\n<p>Template rule: Every timeline item should have an output, owner, planned start, planned finish, dependency and status. Add decision and procurement deadlines beside physical work.</p>\n<h2>A sample residential timeline</h2>\n<p>For a typical independent home, design, approvals and construction may span roughly 10-18 months. The sequence below is a planning framework, not a promise. Plot conditions, building size, structural complexity, local approvals, monsoon, labour, procurement and owner decisions can change it.</p>\n<h3>Phase 1: Brief, survey and concept - 3 to 6 weeks</h3>\n<ul>\n<li>Verify survey, site access, levels, utilities and applicable rules.</li>\n<li>Confirm household brief, target area, quality and affordability ceiling.</li>\n<li>Develop and approve concept options with a feasibility estimate.</li>\n</ul>\n<h3>Phase 2: Design development and approvals - 6 to 14 weeks</h3>\n<ul>\n<li>Coordinate architecture, structure and major MEP routes.</li>\n<li>Prepare submission drawings and obtain required approvals.</li>\n<li>Resolve critical materials, windows, wet areas and service strategy.</li>\n<li>Update the cost estimate at the design gate.</li>\n</ul>\n<h3>Phase 3: Construction documents, BOQ and tender - 4 to 8 weeks</h3>\n<ul>\n<li>Issue coordinated construction drawings and specifications.</li>\n<li>Measure quantities and prepare the BOQ.</li>\n<li>Invite comparable bids, clarify scope and select the builder.</li>\n<li>Agree the baseline programme, payment terms and mobilisation plan.</li>\n</ul>\n<h3>Phase 4: Mobilisation and substructure - 4 to 8 weeks</h3>\n<ul>\n<li>Site setup, temporary services, safety, setting out and excavation.</li>\n<li>Foundations, plinth, underground services, backfilling and anti-termite treatment as specified.</li>\n<li>Hold-point inspections before concrete and covering work.</li>\n</ul>\n<h3>Phase 5: Superstructure and roof - 8 to 16 weeks</h3>\n<ul>\n<li>Columns, beams, slabs, stairs, masonry and roof construction.</li>\n<li>Coordinate sleeves, shafts and embedded services before concrete or wall closure.</li>\n<li>Begin long-lead procurement for windows, doors, equipment and joinery.</li>\n</ul>\n<h3>Phase 6: Envelope and first-fix services - 8 to 14 weeks</h3>\n<ul>\n<li>Waterproofing, plaster, windows, external doors and weather protection.</li>\n<li>Plumbing, electrical conduits, panels, HVAC routes and specialist systems.</li>\n<li>Pressure tests, waterproofing tests and concealed-work inspections.</li>\n</ul>\n<h3>Phase 7: Finishes and second-fix - 10 to 18 weeks</h3>\n<ul>\n<li>Flooring, ceilings, paint, internal doors and fixed joinery.</li>\n<li>Sanitaryware, switches, lights, equipment and final connections.</li>\n<li>External works, drainage, paving, landscape and boundary elements.</li>\n</ul>\n<h3>Phase 8: Commissioning and handover - 2 to 5 weeks</h3>\n<ul>\n<li>System tests, cleaning, snagging and defect closure.</li>\n<li>As-built drawings, manuals, warranties, approvals and key handover.</li>\n<li>Final account, retention and defects-liability responsibilities.</li>\n</ul>\n<h2>Add a decision timeline</h2>\n<p>The owner may need to approve windows months before installation and sanitaryware before final plumbing points are fixed. Add a separate line for each selection with the latest safe approval date. Include responsible person, options due, sample required, budget allowance and consequence of delay.</p>\n<h2>Add procurement logic</h2>\n<p>For each long-lead item, work backwards from the installation date: delivery, manufacturing, approved shop drawing, sample, technical review, commercial approval and purchase order. Allow time for corrections and replacements. A delivery date without its approval chain is not a procurement plan.</p>\n<h2>The fields your template needs</h2>\n<ul>\n<li>Task ID and work package.</li>\n<li>Activity or decision and measurable output.</li>\n<li>Owner and approver.</li>\n<li>Planned start, planned finish and duration.</li>\n<li>Predecessor or dependency.</li>\n<li>Actual start, actual finish and percent complete.</li>\n<li>Status, blocker, evidence link and recovery action.</li>\n</ul>\n<h2>How to keep the timeline alive</h2>\n<ol>\n<li>Lock a baseline after contract award; do not overwrite it when dates move.</li>\n<li>Update actual progress weekly using evidence, not optimistic percentages.</li>\n<li>Use a rolling three-week look-ahead for day-to-day coordination.</li>\n<li>Track the critical path and near-critical activities separately from the full task list.</li>\n<li>Record reasons for slippage and assign one recovery owner.</li>\n<li>Update forecast completion when logic changes; do not preserve an impossible date through wishful thinking.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>How long does house construction take?</h3>\n<p>A conventional independent home may take roughly 8-14 months for physical construction, plus design and approvals. Complexity, weather, funding and decisions can extend this.</p>\n<h3>What is the critical path?</h3>\n<p>It is the sequence of dependent activities that controls the earliest completion date. Delay to a critical-path activity generally delays the project unless time is recovered elsewhere.</p>\n<h3>How often should a construction timeline be updated?</h3>\n<p>Update working schedules weekly and formally review the baseline variance and forecast at least monthly, or more often on fast-moving projects.</p>\n<h3>Should procurement be in the same timeline?</h3>\n<p>Yes. Design approvals, samples, manufacture, delivery and installation should be linked so the site is not waiting for information or materials.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Turn the template into a live project view in Kallisto: tasks, dependencies, decisions, drawings, procurement, evidence and blockers visible to the people responsible for moving them.</em></p>', 'published', { publishedAt: '2026-08-22T09:00:00.000Z', createdAt: '2026-08-22T09:00:00.000Z', tags: ["Construction Scheduling Software", "Construction Project Tracking Software", "Construction Task Management", "Construction Project Planning Software", "Construction Workflow Management"], seoTitle: 'Construction Timeline Template: Plan the Work, Decisions and Deliveries', metaDescription: 'A realistic residential construction timeline with phases, dependencies, decision gates and a structure your team can actually update.', coverUrl: 'assets/construction-timeline-template.webp' }),
    art('boq-template', 'Business Operations', 'BOQ Template for Construction: The Columns, Rules and Checks You Need', 'A bill of quantities structure that supports comparable bids, cost control, variations and a clean final account.', '<p>BOQ Template for Construction: The Columns, Rules and Checks You Need</p>\n<p>A bill of quantities structure that supports comparable bids, cost control, variations and a clean final account.</p>\n<p><strong>A BOQ is useful only when another person can price, measure and audit it without guessing what the author meant. Its purpose is not to make the project look detailed. It is to turn drawings and specifications into a shared commercial language.</strong></p>\n<p>Core formula: Amount = approved quantity x agreed rate. If quantity or rate is missing, flag the item for action; do not quietly show zero and allow an incomplete total to look valid.</p>\n<h2>Essential BOQ columns</h2>\n<ul>\n<li>Item number: a stable identifier that survives sorting and discussion.</li>\n<li>Work section or cost code: links the item to drawings, schedule and reporting.</li>\n<li>Item description: scope, material, performance, workmanship and relevant references.</li>\n<li>Unit: m, m2, m3, kg, number, set, lump sum or another defined measurement unit.</li>\n<li>Quantity: measured from the stated drawing revision and measurement rules.</li>\n<li>Rate: the agreed unit rate, including clearly defined components.</li>\n<li>Amount: quantity multiplied by rate through a formula.</li>\n<li>Remarks or reference: drawing, specification, assumption, brand allowance or clarification.</li>\n</ul>\n<h2>Recommended BOQ sections for a house</h2>\n<ol>\n<li>Preliminaries, mobilisation, temporary works and safety.</li>\n<li>Site clearing, earthwork and substructure.</li>\n<li>Reinforced concrete, structural steel and masonry.</li>\n<li>Roofing, waterproofing and building envelope.</li>\n<li>Plaster, screed, flooring, wall finishes and painting.</li>\n<li>Doors, windows, hardware, glazing and metalwork.</li>\n<li>Plumbing, drainage, sanitaryware and water systems.</li>\n<li>Electrical, lighting, earthing, backup and low-voltage systems.</li>\n<li>HVAC, solar, lift, automation and other specialist systems where applicable.</li>\n<li>Kitchen, fixed furniture and interiors if included in the construction scope.</li>\n<li>External works, boundary, paving, drainage and landscape.</li>\n<li>Provisional sums, contingencies, taxes and summary.</li>\n</ol>\n<h2>Write descriptions that prevent ambiguity</h2>\n<p>\'Floor tile - 500 sq ft\' is not enough. The bidder needs the tile allowance or specification, size or range, substrate preparation, laying material, pattern, cutting, joints, skirting, wastage treatment and whether taxes are included. Put the right detail in the specification and reference it from the BOQ rather than creating contradictory descriptions.</p>\n<h2>Handle blank and zero correctly</h2>\n<p>Zero can mean the measured quantity is genuinely zero. Blank means information is missing. Those conditions must not be treated as identical. A validation check should fail when a required quantity or rate is blank, and the total should clearly show that the BOQ is incomplete. This small rule prevents false confidence.</p>\n<h2>Separate fixed items from allowances</h2>\n<p>Use provisional sums only for work that is expected but not yet defined enough for a firm quantity or price. State what the allowance covers, who controls selection and how the final amount will be adjusted. Do not scatter arbitrary lump sums through the BOQ to hide incomplete design.</p>\n<h2>Use the BOQ for comparable tendering</h2>\n<ul>\n<li>Issue the same BOQ, drawings, specifications and tender instructions to every bidder.</li>\n<li>Lock the quantity cells if bidders should enter rates only.</li>\n<li>Require bidders to identify exclusions, qualifications and alternative products separately.</li>\n<li>Check abnormally low or high rates at item level.</li>\n<li>Reconcile arithmetic, taxes, provisional sums and grand totals before comparison.</li>\n<li>Do not combine bids with materially different scopes into one ranking.</li>\n</ul>\n<h2>Variation governance</h2>\n<p>A variation register should link the change to BOQ items or new rates, affected drawings, reason, evidence, initiator, cost effect, schedule effect, approver and decision date. Keep pending, approved and rejected changes separate. Only approved variations belong in the approved revised contract value. A scenario total can show the possible effect if pending changes are accepted, but it must be labelled as a scenario.</p>\n<h2>BOQ checks before issue</h2>\n<ul>\n<li>Every priced item has a valid unit, quantity and rate field.</li>\n<li>Formulas extend through every data row and subtotal.</li>\n<li>Section totals reconcile to the grand total.</li>\n<li>No hidden rows, duplicate items or overlapping scope.</li>\n<li>Drawing and specification revisions are stated.</li>\n<li>Tax, escalation, overhead, profit and exclusions are explicit.</li>\n<li>A reviewer can trace representative quantities back to drawings.</li>\n</ul>\n<h2>What a BOQ does not replace</h2>\n<p>A BOQ does not replace coordinated drawings, specifications, contract conditions, method statements or professional judgement. It works with them. If the documents conflict, the contract must state the order of precedence and clarification process.</p>\n<h2>Frequently asked questions</h2>\n<h3>What is a BOQ in construction?</h3>\n<p>A bill of quantities is an itemised document listing work descriptions, units and quantities so contractors can price a common scope and the project can measure cost and changes consistently.</p>\n<h3>Who prepares the BOQ?</h3>\n<p>A quantity surveyor or estimator often prepares it using coordinated drawings and specifications, with input from the architect, engineers and specialist consultants.</p>\n<h3>Can a BOQ be used for labour-only contracts?</h3>\n<p>Yes, but descriptions and rate inclusions must state which materials, tools, equipment, scaffolding, transport and supervision are supplied by the owner or contractor.</p>\n<h3>How are variations added to a BOQ?</h3>\n<p>Use existing contract rates when applicable or agree new rates with evidence. Record quantity, reason, approval and schedule effect, and keep pending changes outside the approved revised total.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto\'s project-linked BOQ workflow is designed to connect quantities, rates, evidence, approvals, variations and payment milestones so the commercial record stays aligned with the project.</em></p>', 'published', { publishedAt: '2026-08-26T09:00:00.000Z', createdAt: '2026-08-26T09:00:00.000Z', tags: ["Construction Cost Estimator", "Construction Document Management", "Construction Resource Management", "Construction Project Management Software", "House Construction Budget Planning"], seoTitle: 'BOQ Template for Construction: The Columns, Rules and Checks You Need', metaDescription: 'A bill of quantities structure that supports comparable bids, cost control, variations and a clean final account.', coverUrl: 'assets/boq-template.webp' }),
    art('construction-checklist', 'Construction', 'Construction Checklist for Homeowners: What to Verify at Every Stage', 'A stage-by-stage checklist for documents, site setup, structure, waterproofing, services, finishes, testing and handover.', '<p>Construction Checklist for Homeowners: What to Verify at Every Stage</p>\n<p>A stage-by-stage checklist for documents, site setup, structure, waterproofing, services, finishes, testing and handover.</p>\n<p><strong>A checklist is not a substitute for qualified site supervision. It is a way to make sure important questions are asked before work is covered, paid for or handed over. The most valuable checks happen at hold points - moments when the next activity would hide the work.</strong></p>\n<p>Use this safely: Assign technical inspections to the architect, structural engineer or relevant consultant. Homeowners should use the checklist to confirm that inspection, evidence and closure actually happened.</p>\n<h2>Before construction starts</h2>\n<ul>\n<li>Land, survey and boundary information verified by appropriate professionals.</li>\n<li>Required approvals and sanctioned drawings available on site.</li>\n<li>Signed contract, BOQ, specifications, programme and payment process agreed.</li>\n<li>Latest architectural, structural and MEP drawings coordinated and issued.</li>\n<li>Builder\'s team, consultant contacts, responsibilities and escalation path confirmed.</li>\n<li>Site safety, temporary water and power, storage, access and neighbour constraints planned.</li>\n</ul>\n<h2>Setting out, excavation and foundation</h2>\n<ul>\n<li>Building lines, setbacks, levels and grid checked against the approved plan.</li>\n<li>Excavation depth and soil condition reviewed; unexpected conditions reported before proceeding.</li>\n<li>Foundation size, reinforcement, cover, laps, starter bars and embedded items inspected before concrete.</li>\n<li>Concrete grade, delivery records, testing and curing requirements followed.</li>\n<li>Underground drainage, sleeves, earthing and service crossings coordinated before backfilling.</li>\n</ul>\n<h2>Structure and masonry</h2>\n<ul>\n<li>Formwork line, level, support and release treatment checked.</li>\n<li>Reinforcement diameter, spacing, anchorage, laps, cover and openings match structural drawings.</li>\n<li>Conduits and sleeves are installed without unauthorised cutting of reinforcement.</li>\n<li>Concrete placement, compaction, sampling, curing and de-shuttering follow the approved method.</li>\n<li>Masonry line, level, bonding, junction details, lintels and service chases are controlled.</li>\n</ul>\n<h2>Waterproofing and roof</h2>\n<ul>\n<li>Surface preparation, slopes, upturns, corners, joints and penetrations match the approved detail.</li>\n<li>Product batch, coverage and application conditions are recorded.</li>\n<li>Wet areas, terraces and tanks are tested for the specified duration before covering.</li>\n<li>Rainwater outlets, overflow and accessible maintenance points are provided.</li>\n<li>No subsequent trade damages the completed membrane without repair and re-test.</li>\n</ul>\n<h2>Plumbing and electrical first fix</h2>\n<ul>\n<li>Pipe material, sizes, routes, supports, gradients and cleanouts are checked.</li>\n<li>Water lines and drainage are pressure or flow tested before concealment.</li>\n<li>Electrical conduits, boxes, panel locations, earthing and circuit strategy match approved drawings.</li>\n<li>Clearances between electrical and plumbing services are maintained.</li>\n<li>Photographs and as-built measurements are captured before walls and floors close.</li>\n</ul>\n<h2>Plaster, flooring and finishes</h2>\n<ul>\n<li>Background surfaces are clean, cured and prepared before plaster or finish.</li>\n<li>Reference samples, mock-ups, colours, patterns and joint layouts are approved.</li>\n<li>Wet-area floors fall to drains without ponding.</li>\n<li>Tiles and stone are checked for hollowness, lippage, alignment and edge finishing.</li>\n<li>Paint system includes the specified preparation, primer and number of coats.</li>\n<li>Completed work is protected from later trades.</li>\n</ul>\n<h2>Doors, windows and joinery</h2>\n<ul>\n<li>Opening sizes and sill levels are verified before manufacture.</li>\n<li>Frames are plumb, securely fixed, sealed and protected.</li>\n<li>Glass, hardware, locks, weather seals and drainage paths match the approved schedule.</li>\n<li>Joinery materials, edge treatment, hardware and internal configuration match approved samples and shop drawings.</li>\n<li>Operation, alignment and finish are checked before final payment.</li>\n</ul>\n<h2>Second fix, testing and commissioning</h2>\n<ul>\n<li>Sanitaryware, taps, switches, fixtures and equipment match approved selections.</li>\n<li>Water pressure, drainage flow, pumps, tanks and hot-water systems are tested.</li>\n<li>Electrical insulation, earthing, protective devices, circuits and backup systems are tested by competent persons.</li>\n<li>HVAC, solar, automation, lift and other specialist systems are commissioned with records.</li>\n<li>The owner receives demonstrations for equipment and isolation points.</li>\n</ul>\n<h2>Handover documents</h2>\n<ul>\n<li>Completed snag list with responsibility and closure evidence.</li>\n<li>As-built architectural, structural and MEP drawings.</li>\n<li>Test reports, approvals, completion documents and occupancy-related records where applicable.</li>\n<li>Product warranties, manuals, supplier contacts, maintenance schedules and spare items.</li>\n<li>Final account, variation status, retention terms, keys and access credentials.</li>\n</ul>\n<h2>How to manage checklist findings</h2>\n<ol>\n<li>Record the issue with location, drawing reference, photograph and date.</li>\n<li>Assign one responsible party and due date.</li>\n<li>Define the required correction or request a technical proposal.</li>\n<li>Verify the correction before marking the item closed.</li>\n<li>Keep unresolved safety or concealed-work issues visible at the project level.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>Can a homeowner inspect structural work?</h3>\n<p>A homeowner can observe and confirm records, but structural inspections should be carried out or authorised by the structural engineer or qualified site professional.</p>\n<h3>When should waterproofing be tested?</h3>\n<p>Test after the system is complete and before it is covered by screed, tile or soil, following the product and consultant\'s specified method and duration.</p>\n<h3>What is a hold point?</h3>\n<p>A hold point is a stage where work should not proceed until a required inspection or approval is completed, typically because the next activity will conceal or lock in the work.</p>\n<h3>What documents should I receive at handover?</h3>\n<p>As-builts, approvals, test reports, warranties, manuals, maintenance information, supplier contacts, final account records and keys or credentials.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Use Kallisto to turn checks into accountable actions: attach site evidence, assign the responsible person, set a due date, track closure and keep unresolved items visible beside the current drawings and project status.</em></p>', 'published', { publishedAt: '2026-08-29T09:00:00.000Z', createdAt: '2026-08-29T09:00:00.000Z', tags: ["Home Building Guide", "How to Build a House", "Construction Project Tracking Software", "Construction Document Management", "Construction Task Management"], seoTitle: 'Construction Checklist for Homeowners: What to Verify at Every Stage', metaDescription: 'A stage-by-stage checklist for documents, site setup, structure, waterproofing, services, finishes, testing and handover.', coverUrl: 'assets/construction-checklist.webp' }),
    art('ai-in-construction', 'Digital Transformation', 'AI in Construction: Where It Creates Real Value - and Where Humans Must Stay in Control', 'A practical view of AI for estimates, drawings, schedules, site evidence, risk and project communication without treating automation as authority.', '<p>AI in Construction: Where It Creates Real Value - and Where Humans Must Stay in Control</p>\n<p>A practical view of AI for estimates, drawings, schedules, site evidence, risk and project communication without treating automation as authority.</p>\n<p><strong>Construction does not suffer from a shortage of data. It suffers from data arriving late, living in different places, using inconsistent names and failing to reach the person who must act. AI becomes valuable when it reduces that friction inside a disciplined workflow - not when it produces confident answers from incomplete information.</strong></p>\n<p>The useful test: Do not ask whether a tool has AI. Ask which decision becomes faster or safer, what project evidence it uses, how the result is checked, and who remains accountable.</p>\n<h2>Why AI in construction is moving from hype to workflow</h2>\n<p>Autodesk\'s 2025 research reported that more than three-quarters of surveyed design-and-make leaders were increasing AI investment. At the same time, industry confidence has become more demanding: organisations want measurable value, reliable data and practical integration. This is healthy. Construction projects cannot afford automation that is impressive in a demo but detached from drawings, contracts and site conditions.</p>\n<h2>1. Document search and project memory</h2>\n<p>An AI construction assistant can help find the latest approved drawing, summarise a meeting, compare revisions or answer a question from project documents. The safe version cites the source, revision and date. It should never silently combine superseded information with current instructions.</p>\n<h2>2. Drawing and quantity assistance</h2>\n<p>Computer vision and document models can help classify drawings, identify symbols, extract schedules and accelerate quantity take-off. Human review remains essential because scale, revisions, drawing conventions, omissions and design intent can change the result. AI should reduce repetitive measurement, not remove professional responsibility.</p>\n<h2>3. Estimating and cost risk</h2>\n<p>AI can map historical items, suggest rate libraries, flag missing fields, detect unusual rates and model scenarios. Its value depends on clean project classifications and local, time-stamped cost data. A model trained on unrelated buildings or regions can create precise-looking but irrelevant estimates.</p>\n<h2>4. Schedule and workflow automation</h2>\n<p>AI can convert meeting actions into tasks, highlight overdue dependencies, draft look-ahead plans and identify patterns that previously led to delay. More advanced systems may propose recovery options. The project manager still needs to validate resource limits, site access, contractual logic and safety.</p>\n<h2>5. Site progress and quality evidence</h2>\n<p>Photo and video analysis can organise site images, compare progress zones, detect missing protective equipment or flag visible defects for review. The system should report uncertainty and create a review task; it should not declare structural safety or quality compliance from an image alone.</p>\n<h2>6. RFIs, submittals and communication</h2>\n<p>AI can draft an RFI from a field observation, route a submittal, summarise unresolved decisions and translate technical updates into homeowner-friendly language. This is especially useful when the original evidence, responsible consultant and approval state stay attached to the message.</p>\n<h2>7. Design exploration</h2>\n<p>Generative systems can explore layouts, massing, visuals, material options and performance scenarios. They are fast at variation. They are not a substitute for site understanding, code compliance, structural logic, cost, constructability or the architect\'s responsibility to the client and public.</p>\n<h2>What must stay under human control</h2>\n<ul>\n<li>Design approval and statutory compliance.</li>\n<li>Structural, fire, electrical and other life-safety decisions.</li>\n<li>Contract interpretation, payment certification and variation approval.</li>\n<li>Final quantities, rates and procurement commitments.</li>\n<li>Worker discipline, safety intervention and site authority.</li>\n<li>Client consent, privacy, confidential documents and sensitive personal data.</li>\n</ul>\n<h2>The data foundation AI needs</h2>\n<p>Before adding an AI layer, fix project identity, document revisions, cost codes, task ownership, approval states and evidence links. Otherwise the system automates ambiguity. Good construction AI is grounded in the current project context and returns traceable outputs.</p>\n<h2>A low-risk adoption path</h2>\n<ol>\n<li>Choose one repetitive, measurable workflow such as meeting actions or document classification.</li>\n<li>Define the authorised data sources and expected output.</li>\n<li>Set human review, confidence and escalation rules.</li>\n<li>Pilot on a limited project and compare cycle time, error rate and user effort.</li>\n<li>Keep an audit trail of source, suggestion, human change and final approval.</li>\n<li>Expand only after the workflow consistently creates net value.</li>\n</ol>\n<h2>The opportunity for Indian construction teams</h2>\n<p>The biggest near-term opportunity is not a fully autonomous site. It is giving architects, engineers, contractors, clients and field teams a shared assistant that understands the project, reduces administrative work and makes exceptions visible. The physical work remains local and human; the information flow can become far more intelligent.</p>\n<h2>Frequently asked questions</h2>\n<h3>How is AI used in construction?</h3>\n<p>Common uses include document search, quantity assistance, cost analysis, schedule support, photo organisation, progress review, safety flagging, RFI drafting and design exploration.</p>\n<h3>Will AI replace architects or construction managers?</h3>\n<p>AI will automate parts of their work, especially repetitive information tasks. Professional judgement, accountability, negotiation, site understanding and life-safety decisions remain human responsibilities.</p>\n<h3>What is the biggest risk of AI construction software?</h3>\n<p>Using incomplete, outdated or irrelevant project data to produce a confident recommendation. Source traceability, revision control and human approval are essential.</p>\n<h3>Where should a small firm begin?</h3>\n<p>Start with one low-risk workflow that has clear inputs and measurable time savings, such as meeting summaries, task extraction or drawing classification.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Hive Studio within Kallisto is the direction of travel: project-aware agents that help create, analyse and review BOQs, estimates, drawings, reports and proposals while keeping the professional and project team in control of approval.</em></p>', 'published', { publishedAt: '2026-09-02T09:00:00.000Z', createdAt: '2026-09-02T09:00:00.000Z', tags: ["AI Construction Software", "AI Construction Assistant", "AI Construction Planning", "AI Workflow Automation", "Intelligent Construction Workspace"], seoTitle: 'AI in Construction: Where It Creates Real Value - and Where Humans Must Stay in Control', metaDescription: 'A practical view of AI for estimates, drawings, schedules, site evidence, risk and project communication without treating automation as authority.', coverUrl: 'assets/ai-in-construction.webp' }),
    art('best-architects-in-india', 'Architecture', 'Best Architects in India: How to Find the Right Practice for Your Project', 'Not a popularity ranking - a transparent way to explore respected practices, verify credentials and choose the architect who fits your site, brief and budget.', '<p>Best Architects in India: How to Find the Right Practice for Your Project</p>\n<p>Not a popularity ranking - a transparent way to explore respected practices, verify credentials and choose the architect who fits your site, brief and budget.</p>\n<p><strong>There is no universally best architect in India. The practice that is right for a climate-responsive home in Kerala may not be right for a high-density office, a heritage intervention or a fast retail rollout. The useful question is: who has the judgement, process and capacity to solve this project well?</strong></p>\n<p>Selection rule: Choose by relevance and delivery fit, not by Instagram reach. Verify registration, study built work, speak to past clients, understand who will lead the project and compare the same scope of services.</p>\n<h2>Notable Indian practices to explore</h2>\n<p>The practices below are examples with distinct approaches and published work. They are not a ranking or a guarantee of availability, suitability or commercial fit. Use them to understand how architectural practices can differ, then build a shortlist around your project type and location.</p>\n<h3>Morphogenesis - climate-responsive work across scales</h3>\n<p>Morphogenesis describes itself as a research-led, climate-responsive architecture and design consultancy with a pan-India presence. Its portfolio spans institutional, commercial, residential and urban work. It is a useful reference when sustainability, passive design and larger multidisciplinary coordination are central.</p>\n<h3>Studio Mumbai - material, craft and making</h3>\n<p>Founded by Bijoy Jain, Studio Mumbai is widely associated with an iterative process involving architects, craftspeople, models and material studies. Its work is a reference for clients interested in deeply considered residential, cultural and hospitality spaces where craft and atmosphere matter.</p>\n<h3>Biome Environmental Solutions - ecological architecture and water</h3>\n<p>Biome is a multidisciplinary practice working in ecological architecture as well as water and sanitation. It is relevant to clients who want sustainability to shape site planning, materials, water systems and daily performance rather than appear as a decorative label.</p>\n<h3>Sanjay Puri Architects - expressive contemporary form</h3>\n<p>Sanjay Puri Architects has a broad published portfolio across residences, offices and hospitality, often recognised for bold form, colour, light and context-responsive planning. Review the specific project team and delivery scope for your scale and city.</p>\n<h3>Anagram Architects - context, ecology and diverse typologies</h3>\n<p>New Delhi-based Anagram Architects describes a multidisciplinary practice interested in ecology, responsible lifestyles and design innovation. Its work across residential, institutional and public contexts is useful for clients seeking a design-led but context-aware approach.</p>\n<h3>Architecture BRIO - site-responsive residential and sustainable design</h3>\n<p>Architecture BRIO works across architecture and interiors with a focus on context, landscape and sustainability. Its published residential and retreat projects are relevant references for difficult sites, natural settings and detailed material work.</p>\n<h2>How to compare architects fairly</h2>\n<ul>\n<li>Project relevance: similar type, scale, climate, budget and approval environment.</li>\n<li>Design thinking: ability to explain decisions beyond style references.</li>\n<li>Technical depth: structure, waterproofing, services, details and constructability.</li>\n<li>Budget discipline: stage-wise estimates, value decisions and variation awareness.</li>\n<li>Team continuity: who wins the project, who designs it and who attends site.</li>\n<li>Communication: response time, decision process, documentation and issue escalation.</li>\n<li>Delivery scope: concept, approvals, consultants, working drawings, tender, site visits and handover.</li>\n<li>References: completed clients, builders and consultants who can describe the process honestly.</li>\n</ul>\n<h2>Verify professional registration</h2>\n<p>The Council of Architecture maintains the register of architects in India and provides an online directory. Verify the registration details of the person taking professional responsibility. Also confirm the firm\'s legal identity, professional indemnity or other coverage where relevant, and who will sign submissions in the project jurisdiction.</p>\n<h2>Ask for a scope before comparing fees</h2>\n<p>A low fee may cover concept drawings and limited visits; a higher fee may include approvals, consultant coordination, detailed drawings, schedules, tender support and construction administration. Compare deliverables, number of options, revision limits, site involvement, consultant scope, travel, taxes and additional services. Fee percentage alone is not a meaningful comparison.</p>\n<h2>Questions for the first meeting</h2>\n<ol>\n<li>What do you see as the hardest part of this site and brief?</li>\n<li>Which built project is most relevant, and what went wrong or changed during it?</li>\n<li>How will you test the area and concept against our budget?</li>\n<li>Who will be our day-to-day architect and who reviews technical work?</li>\n<li>Which consultants are needed and who coordinates them?</li>\n<li>What drawings and schedules will be issued before tender and construction?</li>\n<li>How often do you visit site and how are observations closed?</li>\n<li>How do you handle client changes, additional services and disputes?</li>\n</ol>\n<h2>Red flags</h2>\n<ul>\n<li>A proposal based on area and fee without understanding the brief or site.</li>\n<li>Beautiful images with no technical drawings, completed references or budget context.</li>\n<li>Unclear project leadership or heavy dependence on unnamed junior staff.</li>\n<li>Promises of approval, cost or completion without stated assumptions.</li>\n<li>Resistance to a written scope, deliverable list, programme or change process.</li>\n<li>Use of the title architect without verifiable registration where professional responsibility is required.</li>\n</ul>\n<h2>The best architect is the best fit</h2>\n<p>A strong appointment aligns ambition, budget, working style and responsibility. The architect should challenge a weak brief, explain trade-offs, coordinate specialists, document decisions and stay engaged when the clean concept meets a messy site. That fit is more valuable than a generic top-ten list.</p>\n<h2>Frequently asked questions</h2>\n<h3>Who are the best architects in India?</h3>\n<p>India has many respected practices with different strengths. Examples to explore include Morphogenesis, Studio Mumbai, Biome Environmental Solutions, Sanjay Puri Architects, Anagram Architects and Architecture BRIO. The right choice depends on project fit.</p>\n<h3>How do I verify an architect in India?</h3>\n<p>Use the Council of Architecture online directory to verify registration, then check identity, relevant built work, references, proposal scope and who will take professional responsibility.</p>\n<h3>Should I choose a local architect or a famous firm?</h3>\n<p>Local knowledge can improve approvals, climate response and site coordination. A non-local specialist may add value for a unique brief. Compare the actual delivery team and local execution plan.</p>\n<h3>How many architects should I shortlist?</h3>\n<p>Three to five relevant practices is usually enough for meaningful conversations without turning selection into an unpaid design competition.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto helps clients discover and compare verified architects by service, location, portfolio and project fit, then carry the selected brief, proposals, drawings and decisions into one project workspace.</em></p>', 'published', { publishedAt: '2026-09-05T09:00:00.000Z', createdAt: '2026-09-05T09:00:00.000Z', tags: ["Compare Architects", "Hire Architects Online", "Residential Architects", "Commercial Architects", "Find an Architect Near Me"], seoTitle: 'Best Architects in India: How to Find the Right Practice for Your Project', metaDescription: 'Not a popularity ranking - a transparent way to explore respected practices, verify credentials and choose the architect who fits your site, brief and budg', coverUrl: 'assets/best-architects-in-india.webp' }),
    art('home-building-guide', 'Project Delivery', 'The Home Building Guide Nobody Gives You: Decisions to Make Before the Site Asks', 'A homeowner-first guide to controlling area, scope, professionals, money, quality and changes without trying to become the contractor.', '<p>The Home Building Guide Nobody Gives You: Decisions to Make Before the Site Asks</p>\n<p>A homeowner-first guide to controlling area, scope, professionals, money, quality and changes without trying to become the contractor.</p>\n<p><strong>Most first-time homeowners are told what happens on site, but not what they must decide before site work depends on them. The result is a stream of urgent calls: choose the tile today, approve the window tomorrow, move a wall after the slab is cast. A calmer build comes from moving decisions upstream.</strong></p>\n<p>Your real job: You do not need to manage every worker. You need to define priorities, appoint accountable professionals, make timely decisions, control changes and insist on evidence before approval and payment.</p>\n<h2>Begin with the life, not the room list</h2>\n<p>Write a normal weekday, weekend and festival day. Include work calls, cooking, laundry, deliveries, parking, guests, children, older parents, pets, prayer, hobbies, storage and outdoor use. This reveals relationships and conflicts that a list of three bedrooms and a kitchen cannot.</p>\n<h2>Set three non-negotiables</h2>\n<p>Every project has more aspirations than budget. Choose three outcomes that should survive every trade-off: perhaps a shaded courtyard, a step-free ground floor and a durable low-maintenance envelope. When a new idea arrives, test it against the budget and these priorities.</p>\n<h2>Control area early</h2>\n<p>Area is one of the strongest cost drivers, but not every square foot adds equal value. Ask for a room and circulation area schedule. Challenge oversized passages, duplicated living spaces and rooms without a clear use. Saving 150 sq ft during concept is easier than value-engineering finishes after tender.</p>\n<h2>Choose the team before choosing products</h2>\n<p>An architect, structural engineer and appropriate services consultants will influence more cost and performance than a late product selection. Compare experience, deliverables, coordination and site involvement. Appoint specialists early enough to shape the design, not merely approve what has already been drawn.</p>\n<h2>Ask for stage gates</h2>\n<ul>\n<li>Brief approved: household needs, constraints, area and budget ceiling.</li>\n<li>Concept approved: plan, orientation, massing and feasibility estimate.</li>\n<li>Design development approved: structure, services, materials and updated estimate.</li>\n<li>Construction issue approved: coordinated drawings, schedules, specifications and BOQ.</li>\n<li>Contract award approved: scope, price, programme, team and commercial terms.</li>\n<li>Handover approved: testing, snag closure and documentation complete.</li>\n</ul>\n<h2>Understand what the price excludes</h2>\n<p>A contract total can exclude design fees, approvals, site development, compound wall, utility deposits, fixed interiors, appliances, landscaping, taxes or escalation. Create one owner budget that includes every package, even when different people execute them. This is the number that determines affordability.</p>\n<h2>Create a selection calendar</h2>\n<p>Choose materials in the order the project needs them. Windows, sanitary systems, electrical strategy, kitchen equipment and major finishes can affect drawings and service locations. Do not begin with decorative lights while waterproofing details remain unresolved. Ask the architect for the latest safe decision date and allowance for each selection.</p>\n<h2>Review a sample, not only a catalogue</h2>\n<p>Colour, texture, joints and workmanship change in real light and at real scale. Approve mock-ups for critical finishes, facade details, bathrooms or joinery. Record the sample, brand, code and approval date so the installed work can be compared against it.</p>\n<h2>Treat every change as a trade-off</h2>\n<p>Before approving a change, ask five questions: Why is it needed? What work is affected? What does it cost? Does it move the completion date? What decision or drawing confirms it? Small verbal changes accumulate into large final-account disputes.</p>\n<h2>Pay for verified progress</h2>\n<p>Payment milestones should be measurable and tied to the contract. Require quantities, certification or agreed evidence. Keep material advances, stored materials, completed work, retention and variations distinct. Do not pay simply because a date has arrived.</p>\n<h2>Protect the final weeks</h2>\n<p>Handover often becomes rushed because the family has fixed a move-in date. Build time for testing, cleaning, snagging, corrections and documentation. A home is not complete when it photographs well; it is complete when systems work, defects are closed and the owner can operate and maintain it.</p>\n<h2>The homeowner\'s weekly review</h2>\n<ol>\n<li>What was completed and what evidence supports it?</li>\n<li>What must happen in the next three weeks?</li>\n<li>Which decisions or approvals are due from us?</li>\n<li>What is blocked, who owns it and by when?</li>\n<li>Has any cost or completion forecast changed?</li>\n<li>Which quality issues remain open?</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>What should a first-time homeowner decide first?</h3>\n<p>Set the maximum all-in budget, define household needs and non-negotiables, verify the site, and appoint the architect before committing to area or style.</p>\n<h3>How involved should I be during construction?</h3>\n<p>Stay involved in decisions, budget, changes and milestone reviews, while qualified professionals manage technical inspections and the builder manages execution.</p>\n<h3>How do I avoid decision fatigue?</h3>\n<p>Approve a decision calendar, restrict choices to options that meet the budget and brief, and resolve high-impact items before low-impact finishes.</p>\n<h3>What is the biggest homeowner mistake?</h3>\n<p>Starting work before the design, scope, estimate and responsibilities are sufficiently clear. The apparent time saving usually returns as rework and dispute.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto gives homeowners one place to see the project without managing it through dozens of chats: verified professionals, current drawings, decisions, tasks, site updates, BOQ, milestones, payments and handover records.</em></p>', 'published', { publishedAt: '2026-09-09T09:00:00.000Z', createdAt: '2026-09-09T09:00:00.000Z', tags: ["How to Build a House", "House Construction Services", "Home Construction Budget Planning", "Construction Checklist", "How to Choose a Builder"], seoTitle: 'The Home Building Guide Nobody Gives You: Decisions to Make Before the Site Asks', metaDescription: 'A homeowner-first guide to controlling area, scope, professionals, money, quality and changes without trying to become the contractor.', coverUrl: 'assets/home-building-guide.webp' }),
    art('contractor-vs-builder', 'Practice Management', 'Contractor vs Builder: Who Should You Hire for Your Construction Project?', 'The difference in scope, responsibility, pricing and risk - plus when a general contractor, labour contractor or turnkey builder makes sense.', '<p>Contractor vs Builder: Who Should You Hire for Your Construction Project?</p>\n<p>The difference in scope, responsibility, pricing and risk - plus when a general contractor, labour contractor or turnkey builder makes sense.</p>\n<p><strong>In everyday conversation, builder and contractor are often used as if they mean the same thing. In a contract, they should not be. The title matters less than the written responsibility: who designs, who procures, who supervises, who coordinates specialists, who carries risk and who hands over the completed work.</strong></p>\n<p>Quick distinction: A contractor is typically appointed to execute a defined scope. A builder may offer a broader package that can include design coordination, approvals, procurement and turnkey delivery. Actual responsibilities vary, so trust the contract, not the label.</p>\n<h2>What a general contractor usually does</h2>\n<p>A general contractor executes construction based on drawings, specifications and a contract. The contractor organises labour, materials, equipment, subcontractors, safety, supervision, programme and quality processes within the agreed scope. Design responsibility often remains with the architect and engineers unless the contract explicitly transfers part of it.</p>\n<h2>What a labour contractor does</h2>\n<p>A labour contractor supplies and manages labour for defined trades while the owner purchases materials or appoints suppliers. This can offer cost visibility and material control, but it requires stronger owner-side coordination, measurement, procurement and site management. Savings disappear quickly if materials arrive late or responsibility is unclear.</p>\n<h2>What a builder or turnkey provider may do</h2>\n<p>A home builder may package design, approvals, engineering, procurement, construction and handover under one commercial relationship. This can reduce the owner\'s coordination burden and create single-point responsibility. The trade-off is that the owner must examine specification, design independence, pricing transparency, variation rules and quality control carefully.</p>\n<h2>Contractor vs builder: the practical comparison</h2>\n<ul>\n<li>Design: usually owner-appointed under a traditional contractor model; potentially included or coordinated by a builder.</li>\n<li>Pricing: BOQ/unit-rate, lump sum or package pricing for contractors; often per-square-foot or turnkey lump sum for builders.</li>\n<li>Owner effort: higher when packages and procurement are separate; lower with genuine single-point delivery.</li>\n<li>Transparency: itemised BOQ can expose quantities and rates; turnkey pricing needs a strong inclusion schedule and specification.</li>\n<li>Change control: measured against contract rates in a BOQ model; may follow package rules or new rates in turnkey delivery.</li>\n<li>Design flexibility: potentially greater with an independent architect; may be limited by a builder\'s standard systems or packages.</li>\n<li>Risk: split among owner, consultants and contractor in traditional delivery; more consolidated but priced into turnkey delivery.</li>\n</ul>\n<h2>Choose a contractor when</h2>\n<ul>\n<li>The design and documentation are developed before tender.</li>\n<li>You want an independent architect or consultant to administer the contract.</li>\n<li>The project requires detailed custom work and transparent measurement.</li>\n<li>You have the professional support to coordinate design, procurement and change.</li>\n</ul>\n<h2>Choose a builder or turnkey model when</h2>\n<ul>\n<li>You value single-point responsibility and a packaged delivery process.</li>\n<li>The provider has relevant built projects, a stable technical team and clear standards.</li>\n<li>The specification and exclusions are detailed enough to compare value.</li>\n<li>Design-review, approval, payment, change and quality mechanisms remain explicit.</li>\n</ul>\n<h2>Documents every model needs</h2>\n<ol>\n<li>Clear scope and exclusions.</li>\n<li>Approved drawings, specifications and area definition.</li>\n<li>Price structure, taxes, escalation and provisional allowances.</li>\n<li>Programme, milestones and payment certification rules.</li>\n<li>Roles for design, approvals, procurement, safety and quality.</li>\n<li>Submittal, sample, inspection and testing process.</li>\n<li>Variation, delay, warranty, defect and termination clauses.</li>\n<li>Handover documents and final-account process.</li>\n</ol>\n<h2>The wrong question to ask</h2>\n<p>Do not ask only, \'Who will be cheaper?\' Ask, \'Under which model can this specific team deliver the required quality, with responsibilities and cost visible enough for us to control?\' A cheap structure with fragmented responsibility can become expensive. A turnkey premium can be rational if the provider genuinely absorbs coordination and risk.</p>\n<h2>Frequently asked questions</h2>\n<h3>Is a builder the same as a contractor?</h3>\n<p>Not necessarily. A contractor usually executes a defined construction scope, while a builder may offer a broader design-to-handover package. The written contract determines the real difference.</p>\n<h3>Is turnkey construction better?</h3>\n<p>It can simplify responsibility, but quality depends on the provider, specification, design process, transparency and change rules. Turnkey is a delivery model, not a guarantee.</p>\n<h3>Can I hire an architect and a separate contractor?</h3>\n<p>Yes. This traditional model can provide independent design and contract administration, provided roles and coordination are clear.</p>\n<h3>Which model gives the lowest cost?</h3>\n<p>There is no universal answer. Compare total scope, owner-side management, risk, time, specification, variations and life-cycle quality - not only the quoted total.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Use Kallisto to compare verified contractors, builders and service providers on a clear requirement, then keep the selected proposal, contract scope, BOQ, milestones, evidence and changes connected to the project.</em></p>', 'published', { publishedAt: '2026-09-12T09:00:00.000Z', createdAt: '2026-09-12T09:00:00.000Z', tags: ["Hire Building Contractors", "Hire Home Builders", "Compare Home Builders", "Building Contractors", "Turnkey Home Construction"], seoTitle: 'Contractor vs Builder: Who Should You Hire for Your Construction Project?', metaDescription: 'The difference in scope, responsibility, pricing and risk - plus when a general contractor, labour contractor or turnkey builder makes sense.', coverUrl: 'assets/contractor-vs-builder.webp' }),
    art('how-to-choose-a-builder', 'Practice Management', 'How to Choose a Builder: A Due-Diligence Guide Before You Sign', 'A practical process for shortlisting, checking live projects, comparing bids, testing the team and spotting risk before construction starts.', '<p>How to Choose a Builder: A Due-Diligence Guide Before You Sign</p>\n<p>A practical process for shortlisting, checking live projects, comparing bids, testing the team and spotting risk before construction starts.</p>\n<p><strong>The best time to discover that a builder is overloaded, undocumented or weak at finishing is before the contract. A polished proposal tells you what the company wants to sell. Due diligence tells you how the team actually works when drawings change, suppliers are late and defects must be corrected.</strong></p>\n<p>Selection rule: Shortlist on relevance and capacity, compare on the same scope, verify through completed and live projects, and contract the promises that matter.</p>\n<h2>1. Define the project before searching</h2>\n<p>Prepare a concise brief with location, approximate area, design status, quality expectation, target budget, desired completion and procurement model. A vague request attracts vague prices. Builders cannot be compared fairly if each imagines a different house.</p>\n<h2>2. Build a relevant shortlist</h2>\n<p>Look for completed work similar in building type, scale, structure, finish level and location. A company experienced in apartment shells may not be strong at highly detailed independent homes. Local experience can help with labour, suppliers, approvals and climate, but it does not replace technical capability.</p>\n<h2>3. Verify the business and people</h2>\n<ul>\n<li>Legal entity, tax registration and authorised signatory.</li>\n<li>Office, staff, site supervisors and specialist capacity.</li>\n<li>Insurance, licences or registrations relevant to the work and jurisdiction.</li>\n<li>History of disputes, abandoned projects or repeated complaints where evidence is available.</li>\n<li>The named project manager, engineer and supervisor who will actually deliver your project.</li>\n</ul>\n<h2>4. Visit one completed project</h2>\n<p>A recently completed project shows finish quality; an older project shows durability. Look at waterproofing symptoms, cracks, door and window operation, tile joints, paint, drainage and how services can be maintained. Ask the owner what required correction after handover and how the builder responded.</p>\n<h2>5. Visit one active site</h2>\n<p>A live project reveals the operating system: safety, storage, housekeeping, drawing use, supervision, protection of completed work and respect for neighbours. Ask how inspections, RFIs, samples, measurements and daily progress are recorded. Do not judge only by how busy the site looks.</p>\n<h2>6. Issue the same tender information</h2>\n<p>Give shortlisted builders the same drawings, BOQ, specifications, schedule expectations and commercial instructions. Set one clarification deadline and share material answers with all bidders. Otherwise the cheapest bid may simply be the one that excluded the most.</p>\n<h2>7. Compare the bid below the total</h2>\n<ul>\n<li>Arithmetic, taxes, overhead and profit.</li>\n<li>Major item rates and unusually low or high entries.</li>\n<li>Provisional sums, brand allowances and owner-supplied work.</li>\n<li>Exclusions, qualifications and alternatives.</li>\n<li>Programme, mobilisation and long-lead procurement assumptions.</li>\n<li>Payment front-loading, advances, retention and milestone definition.</li>\n</ul>\n<h2>8. Test the proposed team</h2>\n<p>Interview the project manager and supervisor, not only the salesperson or owner. Give them a real coordination problem from the drawings and ask how they would resolve, document and obtain approval. Confirm how many other sites they manage and what authority they have.</p>\n<h2>9. Speak to references with specific questions</h2>\n<ol>\n<li>Was the final cost close to the approved scope and why did it change?</li>\n<li>Did the builder meet the programme or communicate delay early?</li>\n<li>How were defects, variations and disagreements handled?</li>\n<li>Was the same team present after contract award?</li>\n<li>Would you appoint them again for a similar project?</li>\n</ol>\n<h2>10. Review financial and capacity risk</h2>\n<p>A builder can be technically competent and still fail through cash-flow stress or overcommitment. Understand current workload, procurement credit, reliance on advances and ability to retain key staff. Avoid payment structures that require you to finance work far ahead of verified progress.</p>\n<h2>11. Put the operating rules in the contract</h2>\n<p>Include scope, documents, price basis, programme, responsibilities, submittals, quality checks, safety, measurement, payments, variations, delay, suspension, warranties, defects and termination. State which document prevails if the BOQ, drawing and specification conflict.</p>\n<h2>12. Choose value, not comfort</h2>\n<p>The most reassuring presenter is not always the strongest builder, and the lowest bid is not automatically economical. Select the team whose relevant evidence, delivery capacity, transparent price and contract position create the best probability of a good outcome.</p>\n<h2>Red flags before appointment</h2>\n<ul>\n<li>A price given before reviewing drawings or scope.</li>\n<li>Refusal to provide live-site access or client references.</li>\n<li>Large advance requests without security or procurement evidence.</li>\n<li>A programme with no labour, procurement or decision logic.</li>\n<li>Unclear exclusions or verbal assurances that are missing from the proposal.</li>\n<li>Pressure to start before approvals, drawings, BOQ or contract are ready.</li>\n<li>Different people appearing after selection from those presented during the bid.</li>\n</ul>\n<h2>Frequently asked questions</h2>\n<h3>How many builders should I compare?</h3>\n<p>Three to five qualified builders is usually enough. Too many unqualified bids create noise; too few reduce comparison and negotiation insight.</p>\n<h3>Should I choose the lowest builder quote?</h3>\n<p>Not without normalising scope, specification, exclusions, taxes, programme and payment terms. Investigate unusually low rates because they may indicate omission or future variation risk.</p>\n<h3>What projects should I visit?</h3>\n<p>Visit at least one completed project and one active site similar in type and quality. Older completed work can reveal durability and after-sales response.</p>\n<h3>What should I check in a builder contract?</h3>\n<p>Scope, contract documents, price, schedule, responsibilities, quality, safety, payments, variations, delays, warranties, defects, dispute and termination terms.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto helps turn builder selection into an evidence-led workflow: discover verified providers, issue a structured requirement, compare like-for-like proposals and retain the selected scope, BOQ, milestones and project record after award.</em></p>', 'published', { publishedAt: '2026-09-16T09:00:00.000Z', createdAt: '2026-09-16T09:00:00.000Z', tags: ["Best Home Builders", "Compare Home Builders", "Verified Construction Professionals", "Trusted Construction Experts", "Hire Home Builders"], seoTitle: 'How to Choose a Builder: A Due-Diligence Guide Before You Sign', metaDescription: 'A practical process for shortlisting, checking live projects, comparing bids, testing the team and spotting risk before construction starts.', coverUrl: 'assets/how-to-choose-a-builder.webp' }),
    art('home-construction-budget-planning', 'Business Operations', 'Home Construction Budget Planning: Control the Total, Cash Flow and Changes', 'A homeowner-friendly budget system that covers the full project, protects contingency and connects payments to verified milestones.', '<p>Home Construction Budget Planning: Control the Total, Cash Flow and Changes</p>\n<p>A homeowner-friendly budget system that covers the full project, protects contingency and connects payments to verified milestones.</p>\n<p><strong>A budget is not the contractor\'s quote. It is the owner\'s full financial plan for reaching a usable home. If professional fees, approvals, site works, fixed interiors, utility connections and contingency sit outside the main total, the project can be over budget before construction begins.</strong></p>\n<p>Budget rule: Keep one all-in owner budget, one approved construction baseline and one live forecast. Never let pending ideas or unpaid commitments disappear because they are not yet invoices.</p>\n<h2>Define what the budget includes</h2>\n<ul>\n<li>Surveys, soil investigation, design consultants and specialist studies.</li>\n<li>Approval, testing, utility, insurance and documentation costs.</li>\n<li>Site preparation, temporary works, structure, envelope, finishes and MEP.</li>\n<li>External drainage, driveway, compound wall, gate, landscaping and services.</li>\n<li>Kitchen, wardrobes, fixed furniture, appliances and specialist equipment as applicable.</li>\n<li>Taxes, finance costs, escalation allowance and owner-held contingency.</li>\n<li>Temporary accommodation, moving or other household transition costs if relevant.</li>\n</ul>\n<h2>Use a cost plan before a detailed BOQ</h2>\n<p>At concept stage, divide the budget into major buckets and test whether the proposed area and quality fit. Update the cost plan when the design changes. Do not wait for tender to discover that the plan is unaffordable. As drawings mature, replace allowances with measured quantities and current quotations.</p>\n<h2>A worked Rs 75 lakh planning example</h2>\n<p>Illustrative allocation: For a project budget of Rs 75 lakh excluding land: Rs 4.5 lakh for surveys, design, consultants and approvals; Rs 48 lakh for core building work; Rs 6 lakh for site and external works; Rs 9 lakh for fixed interiors and equipment; and Rs 7.5 lakh as controlled contingency. Your project may need a very different allocation.</p>\n<p>The example is not a recommended percentage formula. It demonstrates that the construction contract is only one part of the owner\'s total. A sloping plot may need more external works; a simple home may use less fixed interior; a complex structure may consume more of the core allowance.</p>\n<h2>Protect contingency</h2>\n<p>Contingency covers residual uncertainty: site conditions, design development, measurement difference and unavoidable change. It should be held by the owner and released through approval. Do not use it to justify optional upgrades at the start. As risk is resolved, the remaining contingency becomes clearer.</p>\n<h2>Plan cash flow, not only total cost</h2>\n<p>Map when consultants, authority fees, advances, structure, finishes, equipment and retention become payable. A project can be affordable in total but fail because funds arrive after major commitments. Align financing, savings and payment milestones with the baseline programme and procurement schedule.</p>\n<h2>Tie payments to measurable milestones</h2>\n<ul>\n<li>Define what must be complete, inspected and documented for each milestone.</li>\n<li>Separate mobilisation advance from completed-work payment.</li>\n<li>Record owner-supplied materials and contractor-stored materials clearly.</li>\n<li>Certify quantities or progress through the agreed professional process.</li>\n<li>Apply retention, taxes and recoveries consistently.</li>\n<li>Do not include pending variations in the approved payable amount.</li>\n</ul>\n<h2>Create three cost views</h2>\n<ol>\n<li>Approved baseline: the original authorised budget at contract award.</li>\n<li>Approved revised budget: baseline plus formally approved variations.</li>\n<li>Forecast at completion: approved revised budget plus expected effects of known risks and pending decisions, clearly labelled.</li>\n</ol>\n<p>Also track committed, certified, paid and remaining amounts. Paid-to-date alone is not a measure of whether the project is within budget; it ignores signed commitments and future work.</p>\n<h2>Decisions that save money without damaging the home</h2>\n<ul>\n<li>Reduce unnecessary area and circulation before reducing performance.</li>\n<li>Simplify structure, roof geometry and facade articulation.</li>\n<li>Standardise opening sizes and coordinate wet areas.</li>\n<li>Invest in waterproofing, drainage and accessible services before decorative upgrades.</li>\n<li>Choose durable local materials and readily supported systems.</li>\n<li>Make major selections early enough to avoid rework and emergency procurement.</li>\n</ul>\n<h2>Common budget failures</h2>\n<ul>\n<li>Treating a per-square-foot rate as an all-inclusive final cost.</li>\n<li>Increasing area during design without updating the estimate.</li>\n<li>Approving finishes outside the BOQ allowance without recording the difference.</li>\n<li>Starting before drawings and scope are coordinated.</li>\n<li>Paying ahead of verified progress.</li>\n<li>Mixing approved variations with ideas that are still under discussion.</li>\n<li>Using contingency for discretionary purchases before risk is retired.</li>\n</ul>\n<h2>Your monthly budget review</h2>\n<ol>\n<li>Reconcile baseline, approved variations and forecast-at-completion.</li>\n<li>Review committed, certified, paid and remaining values by work package.</li>\n<li>List pending decisions with possible cost and deadline.</li>\n<li>Check procurement deposits and long-lead exposure.</li>\n<li>Update cash requirements for the next three months.</li>\n<li>Confirm who can authorise use of contingency.</li>\n</ol>\n<h2>Frequently asked questions</h2>\n<h3>How much contingency should I keep for home construction?</h3>\n<p>A planning allowance of roughly 7-10% is common for many homeowner budgets, but the appropriate amount depends on design maturity, site uncertainty, contract type and market risk. Seek project-specific advice.</p>\n<h3>Should interior work be part of the construction budget?</h3>\n<p>Fixed kitchen, wardrobes, lighting, equipment and built-in interiors should appear in the owner\'s all-in budget even if a separate contractor delivers them.</p>\n<h3>How do I know if the project is over budget?</h3>\n<p>Compare the forecast at completion - not only paid-to-date - against the approved funding ceiling, including committed work, approved variations and known risks.</p>\n<h3>What is the best way to reduce cost?</h3>\n<p>Control area and complexity early, coordinate drawings before work, compare like-for-like bids, make timely decisions and prevent rework. Cutting critical performance or safety is false economy.</p>\n<h2>Build with fewer blind spots</h2>\n<p><em>Kallisto next step: Kallisto can connect the homeowner budget to the project: estimates, BOQ, proposals, approved variations, milestones, payment evidence and live forecast kept visible around one source of truth.</em></p>', 'published', { publishedAt: '2026-09-19T09:00:00.000Z', createdAt: '2026-09-19T09:00:00.000Z', tags: ["House Construction Cost Calculator", "House Construction Cost per Sq Ft", "Construction Cost Estimator", "BOQ Template", "Construction Project Management"], seoTitle: 'Home Construction Budget Planning: Control the Total, Cash Flow and Changes', metaDescription: 'A homeowner-friendly budget system that covers the full project, protects contingency and connects payments to verified milestones.', coverUrl: 'assets/home-construction-budget-planning.webp' }),
  ];
}
function seedGlobal() {
  return {
    navigation: {
      links: [
        { label: 'How it works', href: '#/how-it-works', visible: true },
        { label: 'Features', href: '#/features', visible: true },
        { label: 'Who it’s for', href: '#/who-its-for', visible: true },
        { label: 'Pricing', href: '#/pricing', visible: true },
        { label: 'Blog', href: '#/blog', visible: true }
      ],
      loginLabel: '', loginHref: '', ctaLabel: 'Join early access', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office'
    },
    footer: {
      brandStatement: 'Built in India for construction professionals.', ctaLabel: 'Join the waitlist', ctaHref: 'Kallisto Waitlist.dc.html?type=virtual-office',
      columns: [
        { title: 'Explore', links: [{ label: 'How it works', href: '#/how-it-works' }, { label: 'Features', href: '#/features' }, { label: 'Who it’s for', href: '#/who-its-for' }, { label: 'Pricing', href: '#/pricing' }, { label: 'Blog', href: '#/blog' }] },
        { title: 'For professionals', links: [{ label: 'Architects', href: '#/who-its-for' }, { label: 'Interior Designers', href: '#/who-its-for' }, { label: 'Civil Engineers', href: '#/who-its-for' }, { label: 'Construction Companies', href: '#/who-its-for' }] },
        { title: 'Kallisto', links: [{ label: 'Join the waitlist', href: '#/create-office' }, { label: 'Log in', href: '#/login' }, { label: 'Partner Network', href: 'Kallisto Waitlist.dc.html?type=partner' }, { label: 'Contact', href: '#/contact' }] }
      ],
      copyright: '© 2026 Kallisto Innovations Private Limited'
    },
    contact: { email: 'hello@kallisto.in', phone: '', whatsapp: '', address: 'Kerala, India', instagram: '', linkedin: '', youtube: '' },
    announcement: { message: '', ctaLabel: '', ctaHref: '', startDate: '', endDate: '', enabled: false }
  };
}

function seedDesign() {
  return {
    font: 'Hanken Grotesk', headingScale: 'Default', bodyScale: 'Default', lineHeight: 'Comfortable',
    colors: { primary: '#2668E8', secondary: '#7B5BE6', background: '#FCFBF8', panel: '#F7F6F2', text: '#131312', muted: '#67645D' },
    buttonRadius: 'Pill', cardRadius: 'Large (16px)', inputRadius: 'Medium (10px)', sectionSpacing: 'Default', containerWidth: '1060px'
  };
}

function seedSeoGlobal() {
  return {
    siteTitle: 'Kallisto', separator: '—', defaultMetaDescription: 'A connected virtual office for architects, engineers, designers and construction teams.',
    defaultSocialImage: null, orgSchemaEnabled: true, logoMediaId: null, siteUrl: 'https://kallisto.in', robots: 'index, follow', sitemapStatus: 'Generated automatically'
  };
}

function seedUsers() {
  return [
    { id: 'admin', name: 'Ansel Fernandes', email: 'ansel@kallisto.in', role: 'admin', title: 'Head of Marketing' },
    { id: 'editor', name: 'Priya Nair', email: 'priya@kallisto.in', role: 'editor', title: 'Content Editor' }
  ];
}

function seedMedia() {
  return [
    { id: 'm_hero', fileName: 'hero-desk-2.webp', url: 'assets/hero-desk-2.webp?v=projects-workspace-20260717', format: 'PNG', width: null, height: null, fileSize: null, altText: 'Architectural drawings and project materials arranged around a white workspace', caption: '', focalPoint: { x: 50, y: 40 }, createdAt: nowIso() },
    { id: 'm_hero_alt', fileName: 'hero-desk.webp', url: 'assets/hero-desk.webp', format: 'PNG', width: null, height: null, fileSize: null, altText: '', caption: '', focalPoint: { x: 50, y: 50 }, createdAt: nowIso() }
  ];
}

function seedStore() {
  const pages = seedPages();
  const pageDefaults = {};
  pages.forEach((p) => { pageDefaults[p.id] = deepClone(p.sections); });
  return {
    version: 4,
    session: null,
    users: seedUsers(),
    pages, pageDefaults,
    articles: seedArticles(),
    categories: seedCategories(),
    authors: seedAuthors(),
    media: seedMedia(),
    global: seedGlobal(),
    design: seedDesign(),
    seoGlobal: seedSeoGlobal(),
    revisions: [],
    lastPublishedAt: '2026-06-02T09:00:00.000Z'
  };
}

function _load() {
  if (_cache) return _cache;
  const validSlugs = new Set(["house-construction-cost-calculator", "house-construction-cost-per-sq-ft", "construction-cost-estimator", "best-house-design-ideas", "how-to-build-a-house", "construction-project-planning-guide", "construction-timeline-template", "boq-template", "construction-checklist", "ai-in-construction", "best-architects-in-india", "home-building-guide", "contractor-vs-builder", "how-to-choose-a-builder", "home-construction-budget-planning"]);
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      _cache = JSON.parse(raw);
      if (_cache && _cache.version === 4) {
        // Filter out any articles that are NOT part of the 15 SEO articles
        const filtered = (_cache.articles || []).filter(function(a) { return validSlugs.has(a.slug); });
        const existingSlugs = new Set(filtered.map(function(a) { return a.slug; }));
        const missingSeeds = seedArticles().filter(function(a) { return !existingSlugs.has(a.slug); });
        _cache.articles = filtered.concat(missingSeeds);
        _persist();
        return _cache;
      }
    }
  } catch (e) {}
  _cache = seedStore();
  _persist();
  return _cache;
}
    }
  } catch (e) {}
  _cache = seedStore();
  _persist();
  return _cache;
}
function _persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(_cache)); } catch (e) { /* storage full — prototype adapter only */ }
}

// Assign categoryId now that we have real category objects (done lazily on first load).
function _linkCategories(store) {
  store.articles.forEach((a) => {
    if (!a.categoryId) {
      const c = store.categories.find((c) => c.name === a.categoryName);
      a.categoryId = c ? c.id : store.categories[0].id;
    }
  });
}

function _touchPage(page, user) { page.updatedAt = nowIso(); if (user) page.editedBy = user.name; }
function _touchArticle(a, user) { a.updatedAt = nowIso(); if (user) a.editedBy = user.name; }

function _diffSummary(prevSections, nextSections) {
  if (!prevSections) return 'Initial version';
  const changed = [];
  nextSections.forEach((s) => {
    const prev = prevSections.find((p) => p.id === s.id);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(s)) changed.push((KIND_META[s.kind] || {}).label || s.kind);
  });
  if (!changed.length) return 'No content changes';
  return 'Updated ' + changed.slice(0, 4).join(', ') + (changed.length > 4 ? ' and ' + (changed.length - 4) + ' more' : '');
}

function _addRevision(store, entityType, entityId, snapshot, note, user, state) {
  store.revisions.unshift({ id: uid('rev'), entityType, entityId, snapshot: deepClone(snapshot), note, editedBy: user ? user.name : 'System', createdAt: nowIso(), state });
  if (store.revisions.length > 300) store.revisions.length = 300;
}

function _forbidden() { return { ok: false, error: 'forbidden', message: 'Your Editor role can’t perform this action. Ask an Admin to publish or change settings.' }; }

// ---------------------------------------------------------------------------
// SEO + publish validation
// ---------------------------------------------------------------------------
function computeSeoIssues(kind, seo, extra) {
  extra = extra || {};
  const issues = [];
  const title = (seo && seo.title) || '';
  const meta = (seo && seo.metaDescription) || '';
  if (!title.trim()) issues.push({ field: 'title', message: 'Missing SEO title', severity: 'error' });
  else if (title.length > 60) issues.push({ field: 'title', message: 'SEO title is longer than 60 characters (' + title.length + ')', severity: 'warning' });
  if (!meta.trim()) issues.push({ field: 'metaDescription', message: 'Missing meta description', severity: 'warning' });
  else if (meta.length > 160) issues.push({ field: 'metaDescription', message: 'Meta description is longer than 160 characters (' + meta.length + ')', severity: 'warning' });
  if (kind === 'article') {
    if (!extra.coverImageId) issues.push({ field: 'cover', message: 'Missing cover image', severity: 'warning' });
    if (extra.coverImageId && !extra.coverAlt) issues.push({ field: 'coverAlt', message: 'Cover image is missing alt text', severity: 'warning' });
    if (!seo.canonicalUrl) issues.push({ field: 'canonical', message: 'Missing canonical URL', severity: 'warning' });
    if (!(seo.internalLinks || []).length) issues.push({ field: 'internalLinks', message: 'No internal links in this article', severity: 'warning' });
  }
  if (!seo.index) issues.push({ field: 'index', message: 'This page is set to noindex — it will not appear in search results', severity: 'warning' });
  if (extra.duplicateSlug) issues.push({ field: 'slug', message: 'Another item already uses this slug', severity: 'error' });
  return issues;
}

function computePageChecklist(page) {
  const items = [];
  const heroLike = page.sections.find((s) => s.kind === 'hero');
  items.push({ label: 'Page has a title', status: page.title.trim() ? 'pass' : 'fail' });
  items.push({ label: 'Hero heading is filled in', status: heroLike && heroLike.fields.heading && heroLike.fields.heading.trim() ? 'pass' : (heroLike ? 'fail' : 'pass') });
  const missingAlt = page.sections.some((s) => s.fields && s.fields.image && s.fields.image.mediaId && !s.fields.image.alt);
  items.push({ label: 'Images have alt text', status: missingAlt ? 'warn' : 'pass' });
  const seoIssues = computeSeoIssues('page', page.seo, {});
  items.push({ label: 'SEO fields reviewed', status: seoIssues.some((i) => i.severity === 'error') ? 'fail' : (seoIssues.length ? 'warn' : 'pass') });
  items.push({ label: 'Mobile preview reviewed', status: 'warn' });
  return items;
}

function computeArticleChecklist(a) {
  const items = [];
  items.push({ label: 'Title is filled in', status: a.title.trim() ? 'pass' : 'fail' });
  items.push({ label: 'Body has content', status: wordCount(a.body) >= 30 ? 'pass' : 'fail' });
  items.push({ label: 'Cover image present', status: a.coverImageId ? 'pass' : 'warn' });
  items.push({ label: 'Cover image has alt text', status: a.coverImageId && !a.coverAlt ? 'warn' : 'pass' });
  const seoIssues = computeSeoIssues('article', a.seo, { coverImageId: a.coverImageId, coverAlt: a.coverAlt });
  items.push({ label: 'SEO fields reviewed', status: seoIssues.some((i) => i.severity === 'error') ? 'fail' : (seoIssues.length ? 'warn' : 'pass') });
  items.push({ label: 'Mobile preview reviewed', status: 'warn' });
  return items;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export const CMSData = {
  KIND_META,
  helpers: { fmtDate, fmtDateTime, timeAgo, wordCount, readingTime, slugify, uid },

  // ---- auth ----
  listDemoUsers() { return deepClone(_load().users); },
  getSession() { return deepClone(_load().session); },
  login(userId) {
    const store = _load();
    const u = store.users.find((x) => x.id === userId);
    if (!u) return { ok: false, error: 'not_found' };
    store.session = { id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, loginAt: nowIso() };
    _persist();
    return { ok: true, session: deepClone(store.session) };
  },
  logout() { const store = _load(); store.session = null; _persist(); },

  // ---- pages ----
  getPages() { const store = _load(); _linkCategories(store); return deepClone(store.pages); },
  getPage(id) { return deepClone(_load().pages.find((p) => p.id === id) || null); },
  pageStatus(page) {
    if (!page.publishedSnapshot) return 'draft';
    const same = JSON.stringify({ s: page.sections, seo: page.seo }) === JSON.stringify({ s: page.publishedSnapshot.sections, seo: page.publishedSnapshot.seo });
    return same ? 'published' : 'changed';
  },
  updateSectionField(pageId, sectionId, patch, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const section = page.sections.find((s) => s.id === sectionId); if (!section) return { ok: false };
    Object.assign(section.fields, patch);
    _touchPage(page, user); _persist();
    return { ok: true };
  },
  setSectionList(pageId, sectionId, listKey, list, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const section = page.sections.find((s) => s.id === sectionId); if (!section) return { ok: false };
    section.fields[listKey] = list;
    _touchPage(page, user); _persist();
    return { ok: true };
  },
  setSectionVisible(pageId, sectionId, visible, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const section = page.sections.find((s) => s.id === sectionId); if (!section || (KIND_META[section.kind] || {}).locked) return { ok: false };
    section.visible = visible; _touchPage(page, user); _persist();
    return { ok: true };
  },
  reorderSection(pageId, sectionId, direction, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const movable = page.sections.filter((s) => !(KIND_META[s.kind] || {}).locked).sort((a, b) => a.order - b.order);
    const idx = movable.findIndex((s) => s.id === sectionId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= movable.length) return { ok: false };
    const a = movable[idx], b = movable[swapIdx];
    const tmp = a.order; a.order = b.order; b.order = tmp;
    _touchPage(page, user); _persist();
    return { ok: true };
  },
  duplicateSection(pageId, sectionId, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const section = page.sections.find((s) => s.id === sectionId); if (!section || (KIND_META[section.kind] || {}).locked) return { ok: false };
    const copy = deepClone(section); copy.id = uid('sec');
    page.sections.forEach((s) => { if (s.order > section.order) s.order += 1; });
    copy.order = section.order + 1;
    page.sections.push(copy);
    _touchPage(page, user); _persist();
    return { ok: true, newId: copy.id };
  },
  restoreSectionDefault(pageId, sectionId, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const defaults = (store.pageDefaults || {})[pageId] || [];
    const def = defaults.find((s) => s.id === sectionId);
    const section = page.sections.find((s) => s.id === sectionId);
    if (!def || !section) return { ok: false };
    section.fields = deepClone(def.fields);
    _touchPage(page, user); _persist();
    return { ok: true };
  },
  updatePageMeta(pageId, patch, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    if (patch.title !== undefined) page.title = patch.title;
    if (patch.seo) Object.assign(page.seo, patch.seo);
    _touchPage(page, user); _persist();
    return { ok: true };
  },
  saveDraft(pageId, user) {
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const prevRev = store.revisions.find((r) => r.entityType === 'page' && r.entityId === pageId);
    _touchPage(page, user);
    _addRevision(store, 'page', pageId, { sections: page.sections, seo: page.seo }, _diffSummary(prevRev ? prevRev.snapshot.sections : null, page.sections), user, 'draft');
    _persist();
    return { ok: true };
  },
  publishPage(pageId, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    page.publishedSnapshot = deepClone({ sections: page.sections, seo: page.seo });
    page.publishedAt = nowIso(); _touchPage(page, user);
    _addRevision(store, 'page', pageId, { sections: page.sections, seo: page.seo }, 'Published', user, 'published');
    store.lastPublishedAt = nowIso();
    _persist();
    return { ok: true };
  },
  restorePageRevision(pageId, revisionId, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const page = store.pages.find((p) => p.id === pageId); if (!page) return { ok: false };
    const rev = store.revisions.find((r) => r.id === revisionId); if (!rev) return { ok: false };
    page.sections = deepClone(rev.snapshot.sections); page.seo = deepClone(rev.snapshot.seo);
    _touchPage(page, user);
    _addRevision(store, 'page', pageId, { sections: page.sections, seo: page.seo }, 'Restored from ' + fmtDateTime(rev.createdAt), user, 'draft');
    _persist();
    return { ok: true };
  },
  getPageChecklist(page) { return computePageChecklist(page); },
  getPageSeoIssues(page) { return computeSeoIssues('page', page.seo, {}); },

  // ---- media ----
  getMedia() { return deepClone(_load().media); },
  getMediaItem(id) { return deepClone(_load().media.find((m) => m.id === id) || null); },
  async _processImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, 1920 / img.width);
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          let data = file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
          if (data.length > 4200000) data = c.toDataURL('image/jpeg', 0.78);
          resolve({ data, width: img.width, height: img.height });
        };
        img.onerror = () => reject(new Error('Could not read that image'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read that file'));
      reader.readAsDataURL(file);
    });
  },
  async addMediaFromFile(file) {
    const dataUrl = await this._processImageFile(file);
    const store = _load();
    const item = {
      id: uid('m'), fileName: file.name, url: dataUrl.data, format: (file.type.split('/')[1] || 'image').toUpperCase(),
      width: dataUrl.width, height: dataUrl.height, fileSize: file.size, altText: '', caption: '', focalPoint: { x: 50, y: 50 }, createdAt: nowIso()
    };
    store.media.unshift(item); _persist();
    return deepClone(item);
  },
  async replaceMediaFile(id, file) {
    const dataUrl = await this._processImageFile(file);
    const store = _load();
    const m = store.media.find((x) => x.id === id); if (!m) return { ok: false };
    m.url = dataUrl.data; m.width = dataUrl.width; m.height = dataUrl.height; m.fileSize = file.size;
    m.fileName = file.name; m.format = (file.type.split('/')[1] || 'image').toUpperCase();
    _persist();
    return { ok: true };
  },
  updateMedia(id, patch) {
    const store = _load();
    const m = store.media.find((x) => x.id === id); if (!m) return { ok: false };
    Object.assign(m, patch); _persist();
    return { ok: true };
  },
  deleteMedia(id, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    store.media = store.media.filter((m) => m.id !== id); _persist();
    return { ok: true };
  },
  getMediaUsage(mediaId) {
    const store = _load();
    const usage = [];
    store.pages.forEach((p) => {
      p.sections.forEach((s) => {
        if (s.fields && s.fields.image && s.fields.image.mediaId === mediaId) usage.push({ type: 'page', id: p.id, label: p.title + ' — ' + ((KIND_META[s.kind] || {}).label || s.kind) });
        if (s.fields && Array.isArray(s.fields.logos)) s.fields.logos.forEach((lg) => { if (lg.mediaId === mediaId) usage.push({ type: 'page', id: p.id, label: p.title + ' — logo strip' }); });
      });
      if (p.seo && p.seo.socialImage === mediaId) usage.push({ type: 'page', id: p.id, label: p.title + ' — social image' });
    });
    store.articles.forEach((a) => {
      if (a.coverImageId === mediaId) usage.push({ type: 'article', id: a.id, label: a.title + ' — cover' });
      if (a.seo && (a.seo.ogImage === mediaId || a.seo.socialImage === mediaId)) usage.push({ type: 'article', id: a.id, label: a.title + ' — social image' });
    });
    return usage;
  },

  // ---- articles ----
  getArticles() { const store = _load(); _linkCategories(store); return deepClone(store.articles); },
  getArticle(id) { const store = _load(); _linkCategories(store); return deepClone(store.articles.find((a) => a.id === id) || null); },
  createArticle(user) {
    const store = _load();
    const a = art('untitled-' + (store.articles.length + 1), 'Practice Management', 'Untitled article', '', '<p></p>', 'draft', {});
    a.categoryId = store.categories[0].id;
    store.articles.unshift(a); _persist();
    return deepClone(a);
  },
  updateArticleField(id, patch, user) {
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    if (patch.seo) { Object.assign(a.seo, patch.seo); delete patch.seo; }
    Object.assign(a, patch);
    _touchArticle(a, user); _persist();
    return { ok: true };
  },
  updateArticleBody(id, html, user) {
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    a.body = html; _touchArticle(a, user); _persist();
    return { ok: true };
  },
  saveArticleDraft(id, user) {
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    const prevRev = store.revisions.find((r) => r.entityType === 'article' && r.entityId === id);
    _touchArticle(a, user);
    _addRevision(store, 'article', id, deepClone(a), prevRev ? 'Draft updated' : 'Initial version', user, 'draft');
    _persist();
    return { ok: true };
  },
  submitForReview(id, user) {
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    a.status = 'in_review'; _touchArticle(a, user); _persist();
    return { ok: true };
  },
  publishArticle(id, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    a.status = 'published'; a.publishedAt = a.publishedAt || nowIso(); a.publishedSnapshot = deepClone(a);
    _touchArticle(a, user);
    _addRevision(store, 'article', id, deepClone(a), 'Published', user, 'published');
    store.lastPublishedAt = nowIso();
    _persist();
    return { ok: true };
  },
  scheduleArticle(id, whenIso, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    a.status = 'scheduled'; a.scheduledAt = whenIso; _touchArticle(a, user); _persist();
    return { ok: true };
  },
  unpublishArticle(id, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    a.status = 'draft'; _touchArticle(a, user); _persist();
    return { ok: true };
  },
  archiveArticle(id, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    a.status = 'archived'; _touchArticle(a, user); _persist();
    return { ok: true };
  },
  deleteArticle(id, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    store.articles = store.articles.filter((a) => a.id !== id); _persist();
    return { ok: true };
  },
  duplicateArticle(id, user) {
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    const copy = deepClone(a); copy.id = uid('art'); copy.title = 'Copy of ' + a.title; copy.slug = slugify(copy.title) + '-' + Math.floor(Math.random() * 900 + 100);
    copy.status = 'draft'; copy.publishedAt = null; copy.publishedSnapshot = null; copy.createdAt = nowIso(); copy.updatedAt = nowIso();
    store.articles.unshift(copy); _persist();
    return { ok: true, newId: copy.id };
  },
  restoreArticleRevision(id, revisionId, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load();
    const a = store.articles.find((x) => x.id === id); if (!a) return { ok: false };
    const rev = store.revisions.find((r) => r.id === revisionId); if (!rev) return { ok: false };
    const keep = { id: a.id, status: a.status, publishedAt: a.publishedAt, publishedSnapshot: a.publishedSnapshot, createdAt: a.createdAt };
    Object.assign(a, deepClone(rev.snapshot), keep);
    _touchArticle(a, user);
    _addRevision(store, 'article', id, deepClone(a), 'Restored from ' + fmtDateTime(rev.createdAt), user, 'draft');
    _persist();
    return { ok: true };
  },
  getArticleChecklist(a) { return computeArticleChecklist(a); },
  getArticleSeoIssues(a) { return computeSeoIssues('article', a.seo, { coverImageId: a.coverImageId, coverAlt: a.coverAlt }); },

  // ---- categories / authors (seeded + saved for Phase 2 editors) ----
  getCategories() { return deepClone(_load().categories); },
  saveCategory(cat, user) {
    const store = _load();
    const existing = store.categories.find((c) => c.id === cat.id);
    if (existing) Object.assign(existing, cat); else store.categories.push(Object.assign({ id: uid('cat') }, cat));
    _persist();
    return { ok: true };
  },
  getAuthors() { return deepClone(_load().authors); },
  saveAuthor(author, user) {
    const store = _load();
    const existing = store.authors.find((a) => a.id === author.id);
    if (existing) Object.assign(existing, author); else store.authors.push(Object.assign({ id: uid('auth') }, author));
    _persist();
    return { ok: true };
  },

  // ---- global content / design / seo (data ready; Phase-2 editors surface these) ----
  getGlobal() { return deepClone(_load().global); },
  saveGlobal(section, patch, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load(); Object.assign(store.global[section], patch); _persist();
    return { ok: true };
  },
  getDesign() { return deepClone(_load().design); },
  saveDesign(patch, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load(); Object.assign(store.design, patch); _persist();
    return { ok: true };
  },
  restoreDesignDefaults(user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load(); store.design = seedDesign(); _persist();
    return { ok: true };
  },
  getSeoGlobal() { return deepClone(_load().seoGlobal); },
  saveSeoGlobal(patch, user) {
    if (!user || user.role !== 'admin') return _forbidden();
    const store = _load(); Object.assign(store.seoGlobal, patch); _persist();
    return { ok: true };
  },

  // ---- revisions ----
  listRevisions(entityType, entityId) {
    return deepClone(_load().revisions.filter((r) => r.entityType === entityType && r.entityId === entityId));
  },
  listAllRevisions(limit) {
    const store = _load();
    return deepClone(store.revisions.slice(0, limit || 40));
  },
  restoreRevision(entityType, entityId, revisionId, user) {
    if (entityType === 'page') return this.restorePageRevision(entityId, revisionId, user);
    if (entityType === 'article') return this.restoreArticleRevision(entityId, revisionId, user);
    return { ok: false };
  },

  // ---- overview aggregates ----
  getOverviewStats() {
    const store = _load(); _linkCategories(store);
    const draftPages = store.pages.filter((p) => this.pageStatus(p) !== 'published');
    const scheduledArticles = store.articles.filter((a) => a.status === 'scheduled');
    let missingSeoCount = 0;
    store.pages.forEach((p) => { missingSeoCount += computeSeoIssues('page', p.seo, {}).length; });
    store.articles.forEach((a) => { missingSeoCount += computeSeoIssues('article', a.seo, { coverImageId: a.coverImageId, coverAlt: a.coverAlt }).length; });
    const mediaMissingAlt = store.media.filter((m) => !m.altText);
    const recentlyPublished = store.articles.filter((a) => a.status === 'published').sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, 5);
    const recentActivity = store.revisions.slice(0, 8);
    return {
      totalPages: store.pages.length,
      draftPages: deepClone(draftPages),
      scheduledArticles: deepClone(scheduledArticles),
      missingSeoCount,
      mediaMissingAlt: deepClone(mediaMissingAlt),
      recentlyPublished: deepClone(recentlyPublished),
      recentActivity: deepClone(recentActivity),
      lastPublishedAt: store.lastPublishedAt
    };
  }
};
