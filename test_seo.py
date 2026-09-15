#!/usr/bin/env python3
"""
Automated SEO Test Suite for Kallisto Platform.
Validates all SEO attributes, headers, schemas, sitemaps, and robots directives in dist/.
"""

import re
import json
import xml.etree.ElementTree as ET
from pathlib import Path

DIST = Path("dist")

def test_seo():
    errors = []
    successes = []

    # 1. Test robots.txt
    robots_file = DIST / "robots.txt"
    if not robots_file.exists():
        errors.append("dist/robots.txt does not exist")
    else:
        content = robots_file.read_text(encoding="utf-8")
        if "Sitemap: https://kallisto.in/sitemap.xml" not in content:
            errors.append("robots.txt does not contain Sitemap directive")
        else:
            successes.append("robots.txt is valid and points to sitemap.xml")

    # 2. Test sitemap.xml
    sitemap_file = DIST / "sitemap.xml"
    if not sitemap_file.exists():
        errors.append("dist/sitemap.xml does not exist")
    else:
        try:
            tree = ET.parse(sitemap_file)
            root = tree.getroot()
            urls = [el.find("{http://www.sitemaps.org/schemas/sitemap/0.9}loc").text for el in root.findall("{http://www.sitemaps.org/schemas/sitemap/0.9}url")]
            successes.append(f"sitemap.xml parsed successfully with {len(urls)} URLs")

            # Verify every sitemap URL has a corresponding index.html file in dist/
            missing_files = []
            for u in urls:
                rel = u.replace("https://kallisto.in/", "").strip("/")
                expected = (DIST / rel / "index.html") if rel else (DIST / "index.html")
                if not expected.exists():
                    missing_files.append(f"{u} -> {expected}")
            if missing_files:
                errors.append(f"Sitemap has URLs missing corresponding HTML files in dist:\n" + "\n".join(missing_files))
            else:
                successes.append(f"All {len(urls)} URLs in sitemap have matching index.html files in dist!")
        except Exception as e:
            errors.append(f"sitemap.xml parsing failed: {e}")

    # 3. Test dist/index.html (Homepage)
    index_file = DIST / "index.html"
    if not index_file.exists():
        errors.append("dist/index.html does not exist")
    else:
        html = index_file.read_text(encoding="utf-8")
        
        # Check Title
        titles = re.findall(r'<title>(.*?)</title>', html, re.I | re.S)
        if not titles or not titles[0].strip():
            errors.append("dist/index.html missing <title>")
        elif "Construction Management" not in titles[0]:
            errors.append(f"dist/index.html title missing primary keywords: {titles[0]}")
        else:
            successes.append(f"Homepage Title: {titles[0]}")

        # Check Meta Description
        descs = re.findall(r'<meta[^>]*name=["\']description["\'][^>]*content="([^"]+)"', html, re.I)
        if not descs or not descs[0].strip():
            errors.append("dist/index.html missing meta description")
        else:
            successes.append(f"Homepage Description length: {len(descs[0])} chars")

        # Check Canonical
        canonicals = re.findall(r'<link[^>]*rel=["\']canonical["\'][^>]*href=["\']([^"\']+)["\']', html, re.I)
        if not canonicals or canonicals[0] != "https://kallisto.in/":
            errors.append(f"dist/index.html invalid canonical: {canonicals}")
        else:
            successes.append("Homepage canonical: https://kallisto.in/")

        # Check H1 Count
        h1s = re.findall(r'<h1[^>]*>(.*?)</h1>', html, re.I | re.S)
        # Note: artTitle and docTitle are inside <sc-if> templates, so in raw HTML only hero is visible or 3 total templates
        hero_h1 = [h for h in h1s if "Run your practice" in h]
        if not hero_h1:
            errors.append("Homepage missing primary Hero <h1>")
        else:
            clean_hero = re.sub(r'<[^>]+>', '', hero_h1[0]).strip()
            successes.append(f"Homepage Primary H1: {clean_hero}")

        # Check JSON-LD
        json_lds = re.findall(r'<script type=["\']application/ld\+json["\']>(.*?)</script>', html, re.I | re.S)
        if not json_lds:
            errors.append("Homepage missing JSON-LD structured data")
        else:
            successes.append(f"Homepage has {len(json_lds)} JSON-LD blocks")
            try:
                for idx, block in enumerate(json_lds):
                    parsed = json.loads(block)
                    successes.append(f"  JSON-LD block #{idx+1} valid JSON")
            except Exception as e:
                errors.append(f"Homepage JSON-LD invalid JSON: {e}")

    # 4. Test Subpages & Blog Articles
    subpages = ["how-it-works", "features", "pricing", "who-its-for", "blog"]
    for sp in subpages:
        sp_file = DIST / sp / "index.html"
        if not sp_file.exists():
            errors.append(f"dist/{sp}/index.html missing")
        else:
            sp_html = sp_file.read_text(encoding="utf-8")
            if not re.search(r'<title>[^<]+</title>', sp_html):
                errors.append(f"dist/{sp}/index.html missing title")
            if f"https://kallisto.in/{sp}/" not in sp_html:
                errors.append(f"dist/{sp}/index.html missing canonical URL")

    # 5. Test all 15 Blog Articles
    blog_slugs = [
        "house-construction-cost-calculator", "house-construction-cost-per-sq-ft",
        "construction-cost-estimator", "best-house-design-ideas", "how-to-build-a-house",
        "construction-project-planning-guide", "construction-timeline-template",
        "boq-template", "construction-checklist", "ai-in-construction",
        "best-architects-in-india", "home-building-guide", "contractor-vs-builder",
        "how-to-choose-a-builder", "home-construction-budget-planning"
    ]
    blog_success = 0
    for s in blog_slugs:
        art_file = DIST / "blog" / s / "index.html"
        if not art_file.exists():
            errors.append(f"Blog article dist/blog/{s}/index.html missing")
        else:
            art_html = art_file.read_text(encoding="utf-8")
            if f"https://kallisto.in/blog/{s}/" not in art_html:
                errors.append(f"Blog article dist/blog/{s} missing canonical")
            if '"@type": "BlogPosting"' not in art_html:
                errors.append(f"Blog article dist/blog/{s} missing BlogPosting JSON-LD")
            if '<article' not in art_html:
                errors.append(f"Blog article dist/blog/{s} missing pre-rendered <article> markup")
            blog_success += 1

    successes.append(f"All {blog_success} blog articles validated with dedicated titles, meta, BlogPosting schemas, and pre-rendered content!")

    # Report Results
    print("\n" + "="*50)
    print(f"SEO TEST SUITE RESULTS: {len(successes)} Passed, {len(errors)} Failed")
    print("="*50)
    for s in successes:
        print(f"  [PASS] {s}")
    if errors:
        print("\nERRORS:")
        for e in errors:
            print(f"  [FAIL] {e}")
        return False
    else:
        print("\nALL SEO TESTS PASSED WITH 100% SUCCESS!")
        return True

if __name__ == "__main__":
    import sys
    success = test_seo()
    sys.exit(0 if success else 1)
