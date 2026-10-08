# Flaticon animated icons

30 assets from Flaticon, designed by Freepik / Magnific, downloaded under the free license with attribution. The root layout credit was removed at the user's request; the source catalog remains here.

- Source catalog: `sources.json` records each icon's author, source page and original GIF URL.
- License: https://www.flaticon.com/license/license.pdf and https://www.flaticon.com/terms-of-use
- Each local GIF is resized to 96 × 96 with original frame durations, with a static PNG frame for idle state and reduced motion. Total GIF size is approximately 3.3 MB.
- `AnimatedIcon.tsx` uses inline SVGs by default, without loading Flaticon images. The home page and the public document header brand icon opt in with `animated`, using PNGs and loading a GIF while its containing button/link/summary/article is hovered or focused. GIF failures retain the static image. All assets are served locally; no third-party scripts, requests or npm dependency are needed.
- The free license requires visible attribution when deploying; provide suitable attribution elsewhere or a license that permits omission. No Premium license has been verified. These assets are integrated into the website; do not offer a standalone icon download pack.
