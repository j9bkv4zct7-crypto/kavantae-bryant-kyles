# Kavantae Bryant-Kyles: services site

Live site: https://j9bkv4zct7-crypto.github.io/kavantae-bryant-kyles/ (GitHub Pages, served from the main branch root)

Plain HTML/CSS/JS, no build step. To preview locally, serve the folder:
  python3 -m http.server 8765   then visit http://127.0.0.1:8765/

Site files: index.html, favicon.ico, css/, js/, assets/.
Not published: qa-tools/ (screenshot + validator tooling) and preview/ (QA screenshots); both are in .gitignore.

Contact: the Email me buttons, the visible address, and the package buttons use mailto:kavantaebryantkyles@gmail.com.

QA tooling: node qa-tools/shot.mjs <url> <width> <height> <dpr> <out.png|-> <fullpage 0/1> [js]
Validator: cd qa-tools && npx html-validate ../index.html
