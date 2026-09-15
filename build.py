#!/usr/bin/env python3
"""
Master Build & Static SEO Generator for Kallisto Platform (kallisto.in)

1. Converts relative paths to absolute root paths (/assets/, /support.js, etc.)
2. Builds dist/index.html and core DC sub-apps (franchise, partners, waitlist, onboarding, admin)
3. Generates dedicated static SEO subpages (how-it-works, features, pricing, who-its-for, blog, contact, privacy, terms)
4. Generates dedicated static pre-rendered SEO pages for all 15 construction blog articles with full HTML and JSON-LD schemas
5. Copies all static assets, sitemaps, robots.txt, and manifests
"""

import os
import re
import json
import shutil
import pathlib

SRC = pathlib.Path(__file__).parent.resolve()
DIST = SRC / "dist"

STATIC_COPIES = [
    "assets",
    "public",
    "support.js",
    "site.webmanifest",
    "robots.txt",
    "sitemap.xml",
    "vercel.json",
    "favicon-16x16.png",
    "favicon-32x32.png",
    "apple-touch-icon.png",
    "android-chrome-192x192.png",
    "android-chrome-512x512.png",
    "favicon.ico",
]

SUBPAGES = {
    "Kallisto Franchise.dc.html": "franchise",
    "Kallisto Partners.dc.html": "partners",
    "Kallisto Waitlist.dc.html": "waitlist",
    "Kallisto Onboarding.dc.html": "onboarding",
    "Kallisto Admin.dc.html": "admin",
}

LANDING_SUBPAGES = {
    "how-it-works": {
        "title": "How It Works — Kallisto Construction Management Platform",
        "description": "See how Kallisto connects construction practices: Set up your virtual office, receive structured client enquiries, track drawing revisions, and manage project milestones.",
        "canonical": "https://kallisto.in/how-it-works/",
        "heading": "Set up your professional office in minutes",
        "subheading": "From first sign-in to a verified public office receiving structured enquiries — here is the complete journey."
    },
    "features": {
        "title": "Features & Project Tools — Kallisto Construction Workspace",
        "description": "Explore Kallisto construction features: Drawing approval tracking, project records, client nudges, verified office profile, and structured client enquiries.",
        "canonical": "https://kallisto.in/features/",
        "heading": "Everything your practice needs to work professionally",
        "subheading": "One intelligent system underneath — identity in front, operations behind."
    },
    "who-its-for": {
        "title": "Who It’s For — Architecture & Construction Practice Software",
        "description": "Kallisto is built for independent architects, civil and structural engineers, turnkey builders, interior designers, and construction companies across India.",
        "canonical": "https://kallisto.in/who-its-for/",
        "heading": "One workspace for every construction practice",
        "subheading": "Built for independent professionals, studios and construction businesses managing projects, clients and teams."
    },
    "pricing": {
        "title": "Transparent Pricing — Kallisto Construction Office",
        "description": "Flexible plans tailored for individual practitioners, growing design studios, and enterprise construction firms. Start with our early access program.",
        "canonical": "https://kallisto.in/pricing/",
        "heading": "Choose the office that fits your practice",
        "subheading": "Early access practices receive complete virtual office capabilities while pricing is finalised."
    },
    "blog": {
        "title": "Construction & Architecture Insights — Kallisto Knowledge Base",
        "description": "Expert guides on house construction cost estimators, BOQ templates, contractor vs builder comparisons, building timelines, and architectural practice management in India.",
        "canonical": "https://kallisto.in/blog/",
        "heading": "Notes for the modern construction practice",
        "subheading": "In-depth guides, calculations, and frameworks for home builders, contractors, and architects."
    },
    "contact": {
        "title": "Contact Us — Kallisto Construction Platform",
        "description": "Get in touch with the Kallisto team. Inquire about early access, platform partnerships, or enterprise integrations for your construction practice.",
        "canonical": "https://kallisto.in/contact/",
        "heading": "Talk to the Kallisto team",
        "subheading": "Questions about early access, verification or the Partner Network — we read everything."
    },
    "privacy": {
        "title": "Privacy Policy — Kallisto",
        "description": "Kallisto privacy policy: How we handle data, project records, and practice confidentiality.",
        "canonical": "https://kallisto.in/privacy/",
        "heading": "Privacy Policy",
        "subheading": "How Kallisto protects practice information and project records."
    },
    "terms": {
        "title": "Terms of Service — Kallisto",
        "description": "Terms and conditions for using the Kallisto intelligent workspace and virtual office platform.",
        "canonical": "https://kallisto.in/terms/",
        "heading": "Terms of Service",
        "subheading": "Agreement and terms for verified offices and partner practices."
    },
}


def make_paths_absolute(content: str) -> str:
    """Convert root-relative and dot-relative asset paths to absolute (/...) paths."""
    # href="favicon..."
    content = re.sub(
        r'''href=["'](apple-touch-icon\.png|favicon-16x16\.png|favicon-32x32\.png|site\.webmanifest|robots\.txt|sitemap\.xml)["']''',
        lambda m: f'href="/{m.group(1)}"',
        content,
    )

    # src="./support.js" -> src="/support.js"
    content = re.sub(r'''src=["']\.\/support\.js["']''', 'src="/support.js"', content)

    # src="assets/..." -> src="/assets/..."
    content = re.sub(r'''src=["'](assets/[^"']+)["']''', lambda m: f'src="/{m.group(1)}"', content)

    # src="public/..." -> src="/public/..."
    content = re.sub(r'''src=["'](public/[^"']+)["']''', lambda m: f'src="/{m.group(1)}"', content)

    # srcSet / srcset
    def fix_srcset(m):
        attr = m.group(1)
        val = re.sub(r'\b(public/[^\s,"]+|assets/[^\s,"]+)', r'/\1', m.group(2))
        return f'{attr}="{val}"'
    content = re.sub(r'''(src[Ss]et)=["']([^"']+)["']''', fix_srcset, content)

    # url('assets/...')
    content = re.sub(r'''url\(["']?(assets\/[^)"'\s]+)["']?\)''', lambda m: f"url('/{m.group(1)}')", content)
    content = re.sub(r'''url\(["']?(public\/[^)"'\s]+)["']?\)''', lambda m: f"url('/{m.group(1)}')", content)

    # href="assets/..."
    content = re.sub(r'''href=["'](assets/[^"']+)["']''', lambda m: f'href="/{m.group(1)}"', content)
    content = re.sub(r'''href=["'](public/[^"']+)["']''', lambda m: f'href="/{m.group(1)}"', content)

    # background-image
    content = re.sub(r'''background-image\s*:\s*(assets\/[^;\s]+)''', lambda m: f'background-image: /{m.group(1)}', content)
    content = re.sub(r'''background-image\s*:\s*(public\/[^;\s]+)''', lambda m: f'background-image: /{m.group(1)}', content)

    return content


def extract_posts(landing_src: str) -> list:
    """Extract POSTS array from Kallisto Landing.dc.html by executing node with a temp script."""
    match = re.search(r'POSTS\s*=\s*(\[[\s\S]*?\]);\s*(?:DOCS|FAQS|TITLES|parseRoute|IMG_KEYS)', landing_src)
    if not match:
        print("  WARNING: Could not extract POSTS from landing page source")
        return []

    posts_raw = match.group(1)
    temp_js = SRC / "_temp_extract_posts.js"
    temp_json = SRC / "_temp_posts.json"
    import subprocess
    try:
        temp_js.write_text(f"const fs = require('fs');\nconst posts = {posts_raw};\nfs.writeFileSync('_temp_posts.json', JSON.stringify(posts));\n", encoding="utf-8")
        subprocess.run(["node", "_temp_extract_posts.js"], cwd=str(SRC), capture_output=True, check=True)
        if temp_json.exists():
            data = json.loads(temp_json.read_text(encoding="utf-8"))
            return data
    except Exception as e:
        print("  Node extraction failed, fallback to empty posts:", e)
    finally:
        if temp_js.exists():
            try: temp_js.unlink()
            except: pass
        if temp_json.exists():
            try: temp_json.unlink()
            except: pass
    return []


def generate_subpage_html(base_html: str, route_key: str, meta: dict) -> str:
    """Generate dedicated static HTML for a landing subpage (/how-it-works, /features, etc.)"""
    html = base_html
    
    # Replace title
    html = re.sub(r'<title>.*?</title>', f'<title>{meta["title"]}</title>', html, flags=re.S)
    
    # Replace meta description
    html = re.sub(r'<meta name="description" content="[^"]*"', f'<meta name="description" content="{meta["description"]}"', html)
    
    # Replace canonical link
    html = re.sub(r'<link rel="canonical" href="[^"]*"', f'<link rel="canonical" href="{meta["canonical"]}"', html)
    
    # Replace og:url and og:title and og:description
    html = re.sub(r'<meta property="og:url" content="[^"]*"', f'<meta property="og:url" content="{meta["canonical"]}"', html)
    html = re.sub(r'<meta property="og:title" content="[^"]*"', f'<meta property="og:title" content="{meta["title"]}"', html)
    html = re.sub(r'<meta property="og:description" content="[^"]*"', f'<meta property="og:description" content="{meta["description"]}"', html)
    
    # Replace twitter title and desc
    html = re.sub(r'<meta name="twitter:title" content="[^"]*"', f'<meta name="twitter:title" content="{meta["title"]}"', html)
    html = re.sub(r'<meta name="twitter:description" content="[^"]*"', f'<meta name="twitter:description" content="{meta["description"]}"', html)

    # Add Breadcrumbs Schema
    breadcrumb_schema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": 1,
                "name": "Home",
                "item": "https://kallisto.in/"
            },
            {
                "@type": "ListItem",
                "position": 2,
                "name": meta["title"].split("—")[0].strip(),
                "item": meta["canonical"]
            }
        ]
    }
    schema_tag = f'\n<script type="application/ld+json">\n{json.dumps(breadcrumb_schema, indent=2)}\n</script>\n'
    html = html.replace('</head>', f'{schema_tag}</head>')

    # Add pre-rendered noscript fallback for web crawlers
    noscript_fallback = f'''
<noscript>
  <div style="max-width:960px;margin:40px auto;padding:24px;font-family:sans-serif;line-height:1.6;">
    <h1>{meta["heading"]}</h1>
    <p style="font-size:18px;color:#555;">{meta["subheading"]}</p>
    <p>{meta["description"]}</p>
    <p><a href="/">Return to Kallisto Construction Platform Home</a></p>
  </div>
</noscript>
'''
    html = html.replace('<body>', f'<body>{noscript_fallback}')

    return html


def generate_article_html(base_html: str, post: dict) -> str:
    """Generate dedicated static pre-rendered HTML for a blog article."""
    slug = post["slug"]
    title = post["title"]
    excerpt = post.get("excerpt", "")
    author = post.get("author", "Kallisto Team")
    date = post.get("date", "2026")
    read = post.get("read", "5 min read")
    cat = post.get("cat", "Construction")
    body_html = post.get("bodyHtml", f"<p>{excerpt}</p>")
    canonical = f"https://kallisto.in/blog/{slug}/"
    cover_img = post.get("coverUrl") or f"/assets/{slug}.png"
    if not cover_img.startswith("http"):
        cover_img = "https://kallisto.in" + ("/" if not cover_img.startswith("/") else "") + cover_img

    page_title = f"{title} | Kallisto Construction Guide"
    meta_desc = excerpt if len(excerpt) > 20 else f"Read {title} on Kallisto, the intelligent workspace for construction practices and architects."

    html = base_html

    # Replace title, description, canonical
    html = re.sub(r'<title>.*?</title>', f'<title>{page_title}</title>', html, flags=re.S)
    html = re.sub(r'<meta name="description" content="[^"]*"', f'<meta name="description" content="{meta_desc}"', html)
    html = re.sub(r'<link rel="canonical" href="[^"]*"', f'<link rel="canonical" href="{canonical}"', html)

    # Replace OG tags
    html = re.sub(r'<meta property="og:type" content="[^"]*"', '<meta property="og:type" content="article"', html)
    html = re.sub(r'<meta property="og:url" content="[^"]*"', f'<meta property="og:url" content="{canonical}"', html)
    html = re.sub(r'<meta property="og:title" content="[^"]*"', f'<meta property="og:title" content="{page_title}"', html)
    html = re.sub(r'<meta property="og:description" content="[^"]*"', f'<meta property="og:description" content="{meta_desc}"', html)
    html = re.sub(r'<meta property="og:image" content="[^"]*"', f'<meta property="og:image" content="{cover_img}"', html)

    # Twitter
    html = re.sub(r'<meta name="twitter:title" content="[^"]*"', f'<meta name="twitter:title" content="{page_title}"', html)
    html = re.sub(r'<meta name="twitter:description" content="[^"]*"', f'<meta name="twitter:description" content="{meta_desc}"', html)
    html = re.sub(r'<meta name="twitter:image" content="[^"]*"', f'<meta name="twitter:image" content="{cover_img}"', html)

    # Article Schema & BreadcrumbList Schema
    article_schema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BlogPosting",
                "@id": f"{canonical}#article",
                "headline": title,
                "description": meta_desc,
                "datePublished": "2026-08-01T09:00:00+05:30",
                "dateModified": "2026-09-15T09:00:00+05:30",
                "author": {
                    "@type": "Person",
                    "name": author
                },
                "publisher": {
                    "@type": "Organization",
                    "name": "Kallisto Innovations Private Limited",
                    "url": "https://kallisto.in",
                    "logo": {
                        "@type": "ImageObject",
                        "url": "https://kallisto.in/assets/og-home.png"
                    }
                },
                "image": cover_img,
                "mainEntityOfPage": {
                    "@type": "WebPage",
                    "@id": canonical
                },
                "articleSection": cat,
                "inLanguage": "en-IN"
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"{canonical}#breadcrumb",
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "name": "Home",
                        "item": "https://kallisto.in/"
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": "Blog",
                        "item": "https://kallisto.in/blog/"
                    },
                    {
                        "@type": "ListItem",
                        "position": 3,
                        "name": title,
                        "item": canonical
                    }
                ]
            }
        ]
    }
    schema_tag = f'\n<script type="application/ld+json">\n{json.dumps(article_schema, indent=2)}\n</script>\n'
    html = html.replace('</head>', f'{schema_tag}</head>')

    # Pre-rendered crawlable content for search engines inside a noscript block and pre-rendered semantic block
    article_markup = f'''
<noscript>
  <article style="max-width:800px;margin:40px auto;padding:24px;font-family:sans-serif;line-height:1.7;color:#131312;">
    <nav style="font-size:14px;margin-bottom:20px;"><a href="/">Home</a> &gt; <a href="/blog/">Blog</a> &gt; <span>{title}</span></nav>
    <header style="margin-bottom:30px;">
      <span style="display:inline-block;padding:4px 10px;background:#DDD3F8;color:#7B5BE6;border-radius:6px;font-size:12px;font-weight:bold;text-transform:uppercase;">{cat}</span>
      <h1 style="font-size:36px;margin:16px 0 12px;line-height:1.15;">{title}</h1>
      <p style="color:#666;font-size:15px;">By <strong>{author}</strong> &bull; {date} &bull; {read}</p>
    </header>
    <div style="font-size:18px;line-height:1.6;font-weight:500;color:#333;margin-bottom:24px;">{excerpt}</div>
    <div class="article-body">
      {body_html}
    </div>
    <footer style="margin-top:48px;padding-top:24px;border-top:1px solid #eee;">
      <p><em>Built with Kallisto &mdash; India's intelligent construction workspace and virtual office for architects, builders, and contractors.</em></p>
      <p><a href="/waitlist/" style="display:inline-block;padding:10px 20px;background:#2668E8;color:#fff;text-decoration:none;border-radius:6px;font-weight:600;">Join Kallisto Early Access</a></p>
    </footer>
  </article>
</noscript>
'''
    html = html.replace('<body>', f'<body>{article_markup}')

    return html


def build():
    print("Starting Kallisto Production Build...")
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir(parents=True)

    # 1. Copy static assets
    print("\n--- Copying Static Assets ---")
    for name in STATIC_COPIES:
        src = SRC / name
        if src.exists():
            dst = DIST / name
            if src.is_dir():
                shutil.copytree(src, dst)
            else:
                shutil.copy2(src, dst)
            print(f"  [OK] Copied {name}")
        else:
            print(f"  [SKIP] Missing static file/dir: {name}")

    # 2. Read and prepare base landing template
    landing_file = SRC / "Kallisto Landing.dc.html"
    if not landing_file.exists():
        raise FileNotFoundError("Kallisto Landing.dc.html not found in root")
    
    landing_src = landing_file.read_text(encoding="utf-8")
    landing_abs = make_paths_absolute(landing_src)

    # Write root dist/index.html
    (DIST / "index.html").write_text(landing_abs, encoding="utf-8")
    print(f"\n[OK] Built dist/index.html ({len(landing_abs)} bytes)")

    # 3. Build subpages (franchise, partners, waitlist, onboarding, admin)
    print("\n--- Building Sub-Applications ---")
    for src_name, subdir in SUBPAGES.items():
        src_path = SRC / src_name
        if not src_path.exists():
            print(f"  [SKIP] Missing application source: {src_name}")
            continue
        content = make_paths_absolute(src_path.read_text(encoding="utf-8"))
        out_dir = DIST / subdir
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(content, encoding="utf-8")
        print(f"  [OK] Built dist/{subdir}/index.html")

    # 4. Generate core SEO subpages (how-it-works, features, pricing, etc.)
    print("\n--- Generating Static Landing Subpages ---")
    for route_key, meta in LANDING_SUBPAGES.items():
        out_dir = DIST / route_key
        out_dir.mkdir(parents=True, exist_ok=True)
        subpage_html = generate_subpage_html(landing_abs, route_key, meta)
        (out_dir / "index.html").write_text(subpage_html, encoding="utf-8")
        print(f"  [OK] Generated dist/{route_key}/index.html")

    # 5. Extract and generate static SEO pages for all 15 blog articles
    print("\n--- Generating Static Blog Articles ---")
    posts = extract_posts(landing_src)
    print(f"  Found {len(posts)} articles in POSTS")
    blog_base_dir = DIST / "blog"
    blog_base_dir.mkdir(parents=True, exist_ok=True)

    for p in posts:
        slug = p.get("slug")
        if not slug:
            continue
        art_dir = blog_base_dir / slug
        art_dir.mkdir(parents=True, exist_ok=True)
        art_html = generate_article_html(landing_abs, p)
        (art_dir / "index.html").write_text(art_html, encoding="utf-8")
        print(f"  [OK] Generated dist/blog/{slug}/index.html ({len(art_html)} bytes)")

    print(f"\n==========================================")
    print(f"Build Complete! All assets and SEO pages generated in {DIST}")
    print(f"==========================================")


if __name__ == "__main__":
    build()
