#!/usr/bin/env python3
"""Assemble public/data/project-manifest.json from the per-project sources.

Sources of truth:
  content/site.json             site chrome, research themes, news, project order
  content/projects/<slug>.json  one file per project write-up

The assembled manifest is a build artifact and is not committed, so each
`kausar/<slug>` revision branch only ever touches a single file.

Usage:
  python3 tools/build_manifest.py            # build
  python3 tools/build_manifest.py --check    # validate only, write nothing
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
SITE_FILE = ROOT / "content" / "site.json"
PROJECT_DIR = ROOT / "content" / "projects"
OUTPUT = ROOT / "public" / "data" / "project-manifest.json"
PAGE_DIR = ROOT / "public" / "projects"

REQUIRED_FIELDS = (
    "slug",
    "tier",
    "status",
    "title",
    "eyebrow",
    "headline",
    "summary",
    "problem",
    "contribution",
    "pipeline",
    "evidence",
    "limitations",
)
LIST_FIELDS = ("pipeline", "evidence")
VALID_TIERS = ("publication", "featured", "supporting")


def load_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise SystemExit(f"missing source file: {path.relative_to(ROOT)}")
    except json.JSONDecodeError as exc:
        raise SystemExit(f"invalid JSON in {path.relative_to(ROOT)}: {exc}")


def is_http_url(url: object) -> bool:
    """True for an absolute http(s) URL with a host and no whitespace or backslashes."""
    if not isinstance(url, str):
        return False
    try:
        parsed = urlsplit(url)
        return (
            parsed.scheme in ("http", "https")
            and bool(parsed.hostname) and parsed.port != 0
            and not any(char.isspace() or char == "\\" for char in url)
        )
    except ValueError:
        return False


def validate_page_url(data: dict, where: object) -> list[str]:
    if "pageUrl" in data and not is_http_url(data["pageUrl"]):
        return [f"{where}: 'pageUrl' must be an absolute HTTP(S) URL"]
    return []


def validate(project: Path, data: dict, expected_slug: str) -> list[str]:
    where = project.relative_to(ROOT)
    errors = []

    if data.get("slug") != expected_slug:
        errors.append(f"{where}: 'slug' must be \"{expected_slug}\"")
    if data.get("tier") not in VALID_TIERS:
        errors.append(f"{where}: 'tier' must be one of {VALID_TIERS}")

    for field in REQUIRED_FIELDS:
        value = data.get(field)
        if value is None or (isinstance(value, str) and not value.strip()):
            errors.append(f"{where}: '{field}' is missing or empty")
    for field in LIST_FIELDS:
        value = data.get(field)
        if value is not None and not isinstance(value, list):
            errors.append(f"{where}: '{field}' must be a list")

    errors.extend(validate_page_url(data, where))

    if not (PAGE_DIR / expected_slug / "index.html").exists():
        errors.append(f"{where}: no page at public/projects/{expected_slug}/index.html")

    return errors


def validate_fragments(content: object, where: str) -> list[str]:
    if not isinstance(content, list) or not content:
        return [f"{where}: 'content' must be a non-empty list"]

    errors = []
    for fragment_index, fragment in enumerate(content):
        part = f"{where}.content[{fragment_index}]"
        if not isinstance(fragment, dict):
            errors.append(f"{part} must be an object")
            continue
        text = fragment.get("text")
        if not isinstance(text, str) or not text.strip():
            errors.append(f"{part}: 'text' must be a non-empty string")
        for field in ("emphasis", "strong"):
            if field in fragment and not isinstance(fragment[field], bool):
                errors.append(f"{part}: '{field}' must be a boolean")
        if "url" in fragment:
            if not is_http_url(fragment["url"]):
                errors.append(f"{part}: 'url' must be an absolute HTTP(S) URL")
    return errors


def validate_bio(bio: object) -> list[str]:
    if not isinstance(bio, list) or not bio:
        return ["content/site.json: 'site.bio' must be a non-empty list"]
    errors = []
    for index, paragraph in enumerate(bio):
        errors.extend(validate_fragments(paragraph, f"content/site.json: site.bio[{index}]"))
    return errors


def validate_news(news: object) -> list[str]:
    errors = []
    if not isinstance(news, list):
        return ["content/site.json: 'news' must be a list"]

    previous_date = None
    for index, item in enumerate(news):
        where = f"content/site.json: news[{index}]"
        if not isinstance(item, dict):
            errors.append(f"{where} must be an object")
            continue

        date = item.get("date")
        if not isinstance(date, str) or not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])", date) or date.startswith("0000"):
            errors.append(f"{where}: 'date' must be a valid YYYY-MM")
        else:
            if previous_date is not None and date > previous_date:
                errors.append(f"{where}: entries must be ordered newest first")
            previous_date = date

        errors.extend(validate_fragments(item.get("content"), where))
    return errors


MONTHS = (
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
)


# Months are counted in Atlanta time, so a merge made on GitHub (dated in UTC)
# late on the last evening of a month still counts toward that month.
SITE_TIME_ZONE = ZoneInfo("America/New_York")


def month_label(iso_date: str) -> str:
    """'2027-01-05T10:00:00-05:00' -> 'January 2027', counted in Atlanta time."""
    when = datetime.fromisoformat(iso_date).astimezone(SITE_TIME_ZONE)
    return f"{MONTHS[when.month - 1]} {when.year}"


def last_updated(root: Path = ROOT) -> dict | None:
    """Date of the latest commit, so the site footer can say when it last changed.

    The deploy workflow builds the manifest from a fresh checkout of main, so this is
    the month of the commit being published. Returns None outside a git checkout.
    """
    try:
        iso = subprocess.run(
            ["git", "log", "-1", "--format=%cI"],
            cwd=root, capture_output=True, text=True, check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None
    if not iso:
        return None
    return {"date": iso, "label": month_label(iso)}


def build() -> tuple[dict, list[str]]:
    site = load_json(SITE_FILE)
    order = site.pop("projectOrder", None)
    if not order:
        raise SystemExit("content/site.json must define 'projectOrder'")

    on_disk = {path.stem for path in PROJECT_DIR.glob("*.json")}
    errors = validate_bio(site.get("site", {}).get("bio"))
    errors.extend(validate_news(site.get("news")))
    for extra in sorted(on_disk - set(order)):
        errors.append(f"content/projects/{extra}.json is not listed in projectOrder")

    projects = []
    for slug in order:
        path = PROJECT_DIR / f"{slug}.json"
        data = load_json(path)
        errors.extend(validate(path, data, slug))
        projects.append(data)

    manifest = {
        "site": site["site"],
        "researchThemes": site["researchThemes"],
        "news": site.get("news"),
        "projects": projects,
    }
    updated = last_updated()
    if updated:
        manifest["lastUpdated"] = updated
    return manifest, errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="validate the sources without writing the manifest",
    )
    args = parser.parse_args()

    manifest, errors = build()
    if errors:
        print("Manifest validation failed:", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    count = len(manifest["projects"])
    if args.check:
        print(f"OK: {count} projects validated.")
        return 0

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Wrote {OUTPUT.relative_to(ROOT)} ({count} projects).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
