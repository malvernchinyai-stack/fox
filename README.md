# Fox Motor Spares — Offline Quotations & Invoices App

An offline-first Android app for **Fox Motor Spares** (motor spares, vehicle
engines and gearboxes) to create and manage **quotations** and **invoices**,
track customers and inventory, and export branded PDFs — all without an
internet connection.

## Branding

The launcher icon, in-app header, and PDF documents use the processed
Fox Motor Spares logo (`assets/fox_logo_transparent.png`, background
removed) and colors sampled directly from it:

| Color        | Hex       | Use                              |
|--------------|-----------|-----------------------------------|
| Fox Orange   | `#EE5D03` | Primary brand color, CTAs, totals |
| Fox Black    | `#0D0D0D` | Headings, wordmark                |
| Fox Silver   | `#868686` | Secondary text, gear/wrench accent|

See `app/src/main/res/values/colors.xml` and
`app/src/main/java/com/foxmotorspares/app/ui/theme/Color.kt`.

## Features

- **Dashboard** — outstanding balance, unpaid invoices, quotation count,
  low-stock alert, quick actions.
- **Customers** — add/edit customer records (name, phone, email, address).
- **Inventory** — items categorized as Engine / Gearbox / Spare Part /
  Accessory / Other, with unit price, stock quantity and low-stock alerts.
- **Quotations** — build a quote from inventory items or free-text lines,
  auto-numbered (`QT-0001…`), tax and totals computed automatically,
  export/share a branded PDF, convert an accepted quote straight into an
  invoice (also decrements stock).
- **Invoices** — auto-numbered (`INV-0001…`), record partial/full payments,
  status tracking (Unpaid / Partially Paid / Paid / Overdue / Cancelled),
  export/share a branded PDF.
- **Settings** — company name, phone, address, email, currency symbol,
  default tax rate, quote validity & invoice due-date windows. Pre-filled
  with Fox Motor Spares' details (0773776238, 17045 Calton Road, Granite
  Side, Harare).
- **100% offline** — a local Room (SQLite) database only; the app requests
  no `INTERNET` permission.

## Tech stack

- Kotlin + Jetpack Compose (Material 3)
- Room (offline SQLite database)
- Jetpack Navigation Compose
- Android's built-in `PdfDocument`/`Canvas` for PDF generation (no external
  PDF library needed)
- Min SDK 24 (Android 7.0+), target/compile SDK 34

## Project structure

```
app/src/main/java/com/foxmotorspares/app/
├── data/              Room entities, DAOs, database, type converters
├── repository/        FoxRepository — single data-access layer
├── pdf/                PdfGenerator — branded quotation/invoice PDFs
├── ui/
│   ├── theme/          Brand colors, typography, Material3 theme
│   ├── navigation/      Nav graph & routes
│   ├── components/     Shared UI (top bar, brand header, chips…)
│   ├── dashboard/        Home screen
│   ├── customers/        Customer list & editor
│   ├── items/             Inventory list & editor
│   ├── quotations/       Quotation list, editor, detail (PDF/convert)
│   ├── invoices/          Invoice list, editor, detail (PDF/payments)
│   └── settings/           Company profile settings
└── util/                 Formatting helpers (currency, date)
```

## Opening & building the project

This project was generated outside of Android Studio (no Android SDK is
available in the generation environment), so it has **not** been
compiled yet — the code has only been checked statically (import/syntax
review). The Gradle wrapper (`gradlew`, `gradlew.bat`,
`gradle/wrapper/gradle-wrapper.jar`) is included, so no separate wrapper
generation step is needed. To build it:

1. Install [Android Studio](https://developer.android.com/studio)
   (Koala or newer) — it bundles a compatible JDK and the Gradle/AGP
   tooling.
2. Open this project folder in Android Studio (**File ▸ Open**).
3. Let Android Studio sync Gradle — it will download the Android SDK
   platform 34 / build-tools if you don't already have them installed.
4. Run on a device or emulator (**Run ▸ Run 'app'**), or build a signed
   APK/AAB via **Build ▸ Generate Signed App Bundle / APK** when you're
   ready to distribute it.

No API keys, backend, or network configuration is required — the app is
fully self-contained and offline.

## Pushing to GitHub

The project is ready to become a git repo as-is (a `.gitignore` is
already included, and it excludes `local.properties`, build output,
and IDE files — no secrets are present anywhere). From this folder:

```sh
git init
git add .
git commit -m "Initial commit: Fox Motor Spares offline app"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## About PWABuilder / progressive web apps

[PWABuilder](https://www.pwabuilder.com/) packages an existing
**website** (one with a web app manifest and service worker) into
installable app bundles for Android, iOS and Windows. This project is
a **native Android app** (Kotlin + Jetpack Compose) — there's no
website, HTML/JS front-end, or service worker for PWABuilder to point
at, so it isn't compatible with this codebase. It doesn't need to be —
the native app already builds directly to an installable APK/AAB via
Android Studio, and can be published to the Play Store or side-loaded
as-is.

A browser-based PWA version of this app (installable from a website,
also usable on iOS/desktop) would be a separate project built with
web technology (HTML/CSS/JS, a service worker for offline caching, and
IndexedDB instead of Room for local storage) — not a conversion of this
Kotlin code, but a parallel implementation of the same features.

## Notes / possible next steps

- Currency defaults to `US$`; change it any time in Settings.
- Tax defaults to 0% (Zimbabwe VAT-registered businesses can set their
  rate in Settings — it will apply to new quotations/invoices).
- PDFs are saved to the app's private external-files "documents" folder
  and shared via the system share sheet (WhatsApp, email, Bluetooth,
  etc. all work offline for local transfer methods).
- Consider adding a database backup/restore-to-file feature if the
  business wants to move data between devices later.
