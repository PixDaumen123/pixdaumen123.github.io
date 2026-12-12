// MYLOFT – Rechnungs-PDF (pdf-lib). Erzeugt aus einem gespeicherten Rechnungsdatensatz ein A4-PDF.
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

export type Seller = {
  name: string; owner?: string | null; address?: string | null; email?: string | null; phone?: string | null;
  tax_no?: string | null; vat_id?: string | null; bank?: string | null;
};
export type Invoice = {
  number: string; kind: "rechnung" | "storno"; is_test: boolean; issued_at: string; service_from: string; service_to: string;
  customer_name: string; customer_email?: string | null; customer_address?: string | null; description: string;
  net_cents: number; vat_cents: number; gross_cents: number; vat_rate: number; vat_mode: string; seller: Seller;
  payment_ref?: string | null; ref_number?: string | null;
};

const TZ = "Europe/Berlin";
const d = (x: string | Date) => new Intl.DateTimeFormat("de-DE", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(x));
const t = (x: string | Date) => new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(x));
const eur = (c: number) => (c / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " EUR";

let fontCache: { reg: Uint8Array; bold: Uint8Array } | null = null;
async function loadFonts(base: string) {
  if (fontCache) return fontCache;
  try {
    const [r, b] = await Promise.all(["Regular", "SemiBold"].map(async (w) => {
      const res = await fetch(`${base}/assets/fonts/pdf/IBMPlexSans-${w}.ttf`);
      if (!res.ok) throw new Error("font " + res.status);
      return new Uint8Array(await res.arrayBuffer());
    }));
    fontCache = { reg: r, bold: b };
    return fontCache;
  } catch (e) {
    console.error("PDF-Schrift nicht ladbar, nutze Helvetica", (e as Error).message);
    return null;
  }
}
// Fallback für Helvetica (nur WinAnsi): türkische u. a. Zeichen umschreiben
const ascii = (s: string) => s.replace(/[şŞğĞıİçÇ]/g, (c) => ({ "ş": "s", "Ş": "S", "ğ": "g", "Ğ": "G", "ı": "i", "İ": "I", "ç": "c", "Ç": "C" }[c]!))
  .normalize("NFKD").replace(/[^\x00-\xFF€]/g, "");

export async function renderInvoicePdf(inv: Invoice, siteBase: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${inv.kind === "storno" ? "Stornorechnung" : "Rechnung"} ${inv.number}`);
  pdf.setAuthor(inv.seller.name); pdf.setCreator("MYLOFT Buchungssystem"); pdf.setProducer("MYLOFT");
  pdf.setCreationDate(new Date(inv.issued_at));
  const fonts = await loadFonts(siteBase);
  let reg: PDFFont, bold: PDFFont, clean = (s: string) => s;
  if (fonts) { pdf.registerFontkit(fontkit); reg = await pdf.embedFont(fonts.reg, { subset: true }); bold = await pdf.embedFont(fonts.bold, { subset: true }); }
  else { reg = await pdf.embedFont(StandardFonts.Helvetica); bold = await pdf.embedFont(StandardFonts.HelveticaBold); clean = ascii; }

  const page: PDFPage = pdf.addPage([595.28, 841.89]);
  const ink = rgb(0.08, 0.08, 0.08), mute = rgb(0.42, 0.43, 0.42), green = rgb(0.184, 0.29, 0.227), line = rgb(0.82, 0.82, 0.8);
  const L = 56, R = 595.28 - 56;
  const text = (s: string, x: number, y: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const f = o.f ?? reg, size = o.size ?? 9.5, str = clean(s);
    const w = f.widthOfTextAtSize(str, size);
    page.drawText(str, { x: o.right ? x - w : x, y, size, font: f, color: o.color ?? ink });
    return w;
  };
  const wrap = (s: string, f: PDFFont, size: number, max: number) => {
    const out: string[] = [];
    for (const para of clean(s).split(/\n/)) {
      let cur = "";
      for (const w of para.split(/\s+/)) {
        const nx = cur ? cur + " " + w : w;
        if (f.widthOfTextAtSize(nx, size) > max && cur) { out.push(cur); cur = w; } else cur = nx;
      }
      out.push(cur);
    }
    return out;
  };
  const hr = (y: number, c = line, th = 0.6) => page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: th, color: c });

  // Kopf
  let y = 785;
  text(inv.seller.name.toUpperCase(), L, y, { f: bold, size: 18 });
  const sellerLine = [inv.seller.owner, ...(inv.seller.address ?? "").split(/\n|,\s*/)].filter(Boolean).join(" · ");
  text(sellerLine, L, y - 16, { size: 8, color: mute });
  if (inv.is_test) text("TESTRECHNUNG, NICHT GÜLTIG", R, y, { f: bold, size: 10, color: rgb(0.6, 0.15, 0.1), right: true });

  // Empfänger (Fensterbereich DIN 5008 ungefähr)
  y = 690;
  text(clean(`${inv.seller.name}, ${(inv.seller.address ?? "").replace(/\n/g, ", ")}`).slice(0, 95), L, y + 18, { size: 7, color: mute });
  const recip = [inv.customer_name, ...(inv.customer_address ? inv.customer_address.split(/\n/) : [])].filter((s) => s.trim());
  recip.slice(0, 6).forEach((r, i) => text(r.trim(), L, y - i * 13, { size: 10.5 }));

  // Rechnungsdaten rechts
  const meta: [string, string][] = [
    [inv.kind === "storno" ? "Stornorechnung Nr." : "Rechnung Nr.", inv.number],
    ["Rechnungsdatum", d(inv.issued_at)],
    ["Leistungsdatum", d(inv.service_from)],
  ];
  if (inv.ref_number) meta.push(["Zu Rechnung", inv.ref_number]);
  meta.forEach(([k, v], i) => { text(k, 360, y - i * 14, { size: 8.5, color: mute }); text(v, R, y - i * 14, { f: i === 0 ? bold : reg, size: 9.5, right: true }); });

  // Titel
  y = 580;
  text(inv.kind === "storno" ? "Stornorechnung" : "Rechnung", L, y, { f: bold, size: 20 });
  y -= 22;
  const intro = inv.kind === "storno"
    ? `Hiermit korrigieren wir die Rechnung ${inv.ref_number ?? ""} um den erstatteten Betrag.`
    : "Vielen Dank für deine Buchung. Wir berechnen dir folgende Leistung:";
  wrap(intro, reg, 9.5, R - L).forEach((l, i) => text(l, L, y - i * 13));

  // Tabelle
  y -= 40;
  hr(y + 14, ink, 0.8);
  text("Pos.", L, y, { size: 8, color: mute }); text("Beschreibung", L + 36, y, { size: 8, color: mute });
  text("Menge", 400, y, { size: 8, color: mute, right: true }); text("Betrag", R, y, { size: 8, color: mute, right: true });
  y -= 8; hr(y);
  y -= 16;
  const descLines = wrap(inv.description, reg, 9.5, 300);
  text("1", L, y); descLines.forEach((l, i) => text(l, L + 36, y - i * 13));
  const sub = `Leistungszeitraum: ${d(inv.service_from)}, ${t(inv.service_from)} bis ${t(inv.service_to)} Uhr`;
  text(sub, L + 36, y - descLines.length * 13, { size: 8.5, color: mute });
  text("1", 400, y, { right: true });
  const lineAmt = inv.vat_mode === "regelbesteuert" ? inv.net_cents : inv.gross_cents;
  text(eur(inv.kind === "storno" ? -lineAmt : lineAmt), R, y, { right: true });
  y -= descLines.length * 13 + 22;
  hr(y);

  // Summen
  y -= 18;
  const sign = inv.kind === "storno" ? -1 : 1;
  const row = (k: string, v: string, b = false) => { text(k, 360, y, { f: b ? bold : reg, size: b ? 10.5 : 9.5 }); text(v, R, y, { f: b ? bold : reg, size: b ? 10.5 : 9.5, right: true }); y -= 15; };
  if (inv.vat_mode === "regelbesteuert") {
    row("Nettobetrag", eur(sign * inv.net_cents));
    row(`Umsatzsteuer ${String(inv.vat_rate).replace(".", ",").replace(/,00$/, "")} %`, eur(sign * inv.vat_cents));
    page.drawLine({ start: { x: 360, y: y + 10 }, end: { x: R, y: y + 10 }, thickness: 0.6, color: line });
    y -= 4; row("Gesamtbetrag", eur(sign * inv.gross_cents), true);
  } else {
    row("Gesamtbetrag", eur(sign * inv.gross_cents), true);
  }

  // Hinweise
  y -= 22;
  const notes: string[] = [];
  if (inv.vat_mode !== "regelbesteuert") notes.push("Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).");
  if (inv.kind === "storno") notes.push(`Der Betrag von ${eur(inv.gross_cents)} wurde über PayPal erstattet.${inv.payment_ref ? " Referenz: " + inv.payment_ref : ""}`);
  else notes.push(`Der Betrag wurde am ${d(inv.issued_at)} per PayPal bezahlt.${inv.payment_ref ? " Transaktions-ID: " + inv.payment_ref : ""} Es ist nichts mehr zu überweisen.`);
  for (const n of notes) { wrap(n, reg, 9, R - L).forEach((l) => { text(l, L, y, { size: 9 }); y -= 12.5; }); y -= 4; }

  // Fuß
  const fy = 92;
  hr(fy + 22, line);
  const col = (lines: string[], x: number) => lines.filter(Boolean).forEach((l, i) => text(l, x, fy + 8 - i * 11, { size: 7.5, color: mute }));
  col([inv.seller.name, inv.seller.owner ?? "", ...(inv.seller.address ?? "").split(/\n/)], L);
  col([inv.seller.phone ? "Tel. " + inv.seller.phone : "", inv.seller.email ?? "", "Instagram @my.loftstudio"], L + 170);
  col([inv.seller.tax_no ? "Steuernummer " + inv.seller.tax_no : "", inv.seller.vat_id ? "USt-IdNr. " + inv.seller.vat_id : "", ...(inv.seller.bank ?? "").split(/\n/)], L + 330);
  page.drawRectangle({ x: 0, y: 0, width: 595.28, height: 6, color: green });

  return await pdf.save();
}
