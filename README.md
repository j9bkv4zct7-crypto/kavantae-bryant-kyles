# Services site (local build, not published)

Plain HTML/CSS/JS, no build step. Open index.html, or serve the folder:
  python3 -m http.server 8765   then visit http://127.0.0.1:8765/

Publish-ready files: index.html, favicon.ico, css/, js/, assets/.
Not for publishing: qa-tools/ (screenshot + validator tooling) and preview/ (QA screenshots); both are in .gitignore.

Before launch:
- Contact: the Email me buttons, the visible address, and the package buttons use mailto:kavantaebryantkyles@gmail.com (owner's personal address, confirmed 2026-12-13; replaces the earlier business address).
- Domain: add <link rel="canonical"> and og:url, and make og:image an absolute URL (see TODO in <head>).

QA tooling: node qa-tools/shot.mjs <url> <width> <height> <dpr> <out.png|-> <fullpage 0/1> [js]
Validator: cd qa-tools && npx html-validate ../index.html
