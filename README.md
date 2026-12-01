# CANELLA Coffee & Patisserie website

Static, dependency-free site (HTML + CSS + vanilla JS). Host on any static host (Vercel, Netlify, nginx, S3).

## Structure
- `index.html`: page structure, SEO meta, schema.org JSON-LD
- `css/styles.css`: design system (burgundy / cream / chocolate / champagne gold)
- `js/menu-data.js`: 111 products / 13 categories, names in uz/ru/en, prices in UZS (generated)
- `js/i18n.js`: all interface text in uz (default), ru, en
- `js/app.js`: menu filters + search, product modal, cart, gallery lightbox, reservation form, language switcher
- `img/menu/*.webp` + `img/menu/2x/*.webp`: product photos from the original archive, gently sharpened (contrast +5%, saturation +4%, unsharp mask), white screenshot-corner remnants trimmed (top 13–16 px on 60 photos), 1x native size + 2x retina versions picked automatically via srcset
- `tools/build.py` + `tools/translations.py`: regenerate data + images from the original archive:
  `python3 tools/build.py <unzipped-archive-folder> .`

## Demo features (no backend)
Reservation and ordering forms validate and prepare a text summary only; nothing is sent.
They are labelled "Demo" in all three languages. To go live, connect `#resForm` and `#orderForm`
submit handlers in `js/app.js` to a backend (e.g. a Telegram bot, CRM or email service).

## Map
The Google Maps embed loads automatically when the site runs on its own domain. Inside sandboxed
previews (e.g. Claude artifacts) third-party frames are blocked, so a styled address card with
"Open in Google Maps" is shown instead.

## Data notes
- Salad item 11 is truncated in both the CSV and the archive's menu sheet ("Салат с рукколой, телятиной и …").
  It is shown as "Салат с рукколой и телятиной" / "Rukkola va buzoq goʻshtli salat" / "Arugula & Veal Salad". Confirm the full name with the owner.
- Logo: `img/logo-canella-gold.png` (dark backgrounds) and `img/logo-canella-red.png` (light backgrounds). Set `data-on="dark"` or `data-on="light"` on any `.logo` link and the right variant shows automatically.

## Services section (Xizmatlar)
Four compact service cards (icon + name only) on a warm cream band between the gallery and the reservation/contact sections; 4 in a row on desktop, 2×2 on mobile. Each card opens its own modal:
1. **Stol band qilish**: opens a modal that hosts the existing reservation form (returned to its section on close).
2. **Buyurtma berish**: order dialog with all 111 menu items (search, categories, quantity controls, live total) feeding the shared cart; checkout offers pickup or delivery with contact fields and address.
3. **Stoldan buyurtma berish**: each table has its own QR code (`?table=N`, also `#table=N`). Opening such a link detects the table automatically, shows a table bar, and orders are prepared with the table number. Includes "call a waiter" and "ask for the bill". Staff can set the number of tables, download each QR as SVG or print them all. QR links use the current page address, so regenerate them once the site is on its final domain.
4. **Tadbirlarni tashkil qilish**: event inquiry form (type, date, time, guests 1–200, contact, special requirements) with validation.

All four are demo-labelled: nothing is sent to the restaurant, and every screen says the request still needs the restaurant's confirmation. To go live, connect the submit handlers in `js/app.js` (`showOrderDone`, `callWaiter`, the `#evForm` and `#resForm` submit handlers) to a backend or the restaurant's admin system.
QR generation uses `js/vendor/qrcode.js` (qrcode-generator by Kazuhiko Arase, MIT licence).
