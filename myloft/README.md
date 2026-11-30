# MY Loft – Webseite mit Slot-Buchung

- Webseite: `index.html`, Assets unter `assets/` (Fonts und Skripte lokal, DSGVO-freundlich)
- Kundenseite (Status/Storno): `buchung/`
- Admin-App (PWA, Push, Freigabe, Einstellungen, Kalender-Abo): `admin/`
- Backend: Supabase Edge Function `myloft` (Quelle: `supabase/functions/myloft/index.ts`), Tabellen `ml_settings`, `ml_bookings`, `ml_push_subscriptions` im Supabase-Projekt „Projekt B“
- WhatsApp-Nummer: `assets/config.js`

Secrets der Edge Function (Supabase → Edge Functions → Secrets):
`PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_ENV` (sandbox|live), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `OWNER_EMAIL`
