/**
 * Receipt information extraction: turns recognised receipt TEXT into
 * structured purchase data. Independent of the OCR engine (any engine that
 * produces text can feed it) and free of imports, so it can be unit-tested
 * with plain Node (`npm test`).
 *
 * Rules
 * - Never invent: a field stays null when it is not found reliably.
 * - Not every number is a price: prices need exactly two decimals
 *   (24.999,00 / 749.99); dates, times, phone and tax numbers are ignored.
 * - Turkish first (TARİH, TOPLAM, FİŞ NO, 1.234,56, dd.mm.yyyy), English supported.
 */

export type ExtractedItem = {
  name: string;
  brand: string | null;
  model: string | null;
  category: string | null; // suggestion only, user can change it
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  sourceLine: string; // the receipt line(s) the item came from
};

export type ExtractedReceipt = {
  storeName: string | null;
  purchaseDate: string | null; // YYYY-MM-DD
  invoiceNumber: string | null;
  receiptNumber: string | null;
  currency: string | null; // TRY | USD | EUR | GBP
  total: number | null;
  warrantyMonths: number | null;
  items: ExtractedItem[];
};

// ---------------------------------------------------------------- helpers

/** Upper-case with Turkish rules, then fold Turkish letters to ASCII (OCR often drops the dots). */
export function fold(s: string): string {
  return s
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .replace(/Ş/g, "S")
    .replace(/Ğ/g, "G")
    .replace(/Ü/g, "U")
    .replace(/Ö/g, "O")
    .replace(/Ç/g, "C");
}

const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/**
 * Money amounts on a line: exactly two decimals, optional thousands separators,
 * optional currency mark or "*" in front. "24.999,00" "*1.849,90" "749.99" "4,524,48".
 */
const AMOUNT_RE = /(?<![\d.,])[*₺$€£]?\s?((?:\d{1,3}(?:[.,]\d{3})+)|\d+)[.,](\d{2})(?![\d.,%])/g;

export type AmountMatch = { value: number; index: number; end: number };

export function findAmounts(line: string): AmountMatch[] {
  const out: AmountMatch[] = [];
  for (const m of line.matchAll(AMOUNT_RE)) {
    const value = Number(m[1].replace(/[.,]/g, "") + "." + m[2]);
    if (Number.isFinite(value)) out.push({ value, index: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  return out;
}

const ACRONYMS = new Set(["USB", "USB-C", "TV", "LED", "LCD", "OLED", "HD", "4K", "HP", "LG", "JBL", "AŞ", "A.Ş.", "LTD", "ŞTİ.", "ŞTİ", "SSD", "HDD", "RAM", "GB", "TB", "AC", "DC", "XL", "PRO", "MAX"]);

/** "SAMSUNG BUZDOLABI RB34" -> "Samsung Buzdolabı RB34". Mixed-case text is left as it is. */
export function tidyCase(s: string): string {
  if (s !== s.toLocaleUpperCase("tr-TR")) return s; // already mixed case
  return s
    .split(/(\s+)/)
    .map((w) => {
      if (!w.trim()) return w;
      if (/\d/.test(w) || ACRONYMS.has(w) || /^(\p{Lu}\.)+\p{Lu}?\.?$/u.test(w)) return w;
      const lower = w.toLocaleLowerCase("tr-TR");
      return lower.charAt(0).toLocaleUpperCase("tr-TR") + lower.slice(1);
    })
    .join("");
}

// ---------------------------------------------------------------- dates

const MONTHS: Record<string, number> = {
  OCAK: 1, SUBAT: 2, MART: 3, NISAN: 4, MAYIS: 5, HAZIRAN: 6, TEMMUZ: 7, AGUSTOS: 8, EYLUL: 9, EKIM: 10, KASIM: 11, ARALIK: 12,
  JAN: 1, JANUARY: 1, FEB: 2, FEBRUARY: 2, MAR: 3, MARCH: 3, APR: 4, APRIL: 4, MAY: 5, JUN: 6, JUNE: 6,
  JUL: 7, JULY: 7, AUG: 8, AUGUST: 8, SEP: 9, SEPT: 9, SEPTEMBER: 9, OCT: 10, OCTOBER: 10, NOV: 11, NOVEMBER: 11, DEC: 12, DECEMBER: 12,
};

function isoIfValid(y: number, m: number, d: number, today: string): string | null {
  if (y < 100) y += 2000;
  if (y < 2000 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== iso) return null; // e.g. 31.02
  if (iso > today) return null; // a purchase cannot be in the future
  return iso;
}

/** All plausible dates on one line, as YYYY-MM-DD. */
export function findDates(line: string, today: string): string[] {
  const out: string[] = [];
  const f = fold(line);
  for (const m of f.matchAll(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g)) {
    const iso = isoIfValid(+m[1], +m[2], +m[3], today);
    if (iso) out.push(iso);
  }
  for (const m of f.matchAll(/(?<![\d.])(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?![\d.])/g)) {
    const a = +m[1], b = +m[2], y = +m[3];
    // Turkish / European order dd.mm.yyyy; only switch to US mm/dd when dd.mm is impossible
    const iso = a <= 12 && b > 12 ? isoIfValid(y, a, b, today) : isoIfValid(y, b, a, today);
    if (iso) out.push(iso);
  }
  for (const m of f.matchAll(/(?<!\d)(\d{1,2})\s+([A-Z]{3,9})\.?\s+(\d{4})(?!\d)/g)) {
    const month = MONTHS[m[2]];
    const iso = month ? isoIfValid(+m[3], month, +m[1], today) : null;
    if (iso) out.push(iso);
  }
  return out;
}

// ---------------------------------------------------------------- keywords

const TOTAL_RE = /\b(GENEL TOPLAM|TOPLAM|ODENECEK( TUTAR)?|GRAND TOTAL|TOTAL|AMOUNT DUE|BALANCE DUE|TOTAL DUE)\b/;
/** Total-looking lines that are NOT the amount paid. */
const NOT_TOTAL_RE = /TOPKDV|TOPLAM KDV|KDV TOPLAM|ARA ?TOPLAM|SUB ?-?TOTAL|TOTAL (VAT|TAX)|INDIRIM TOPLAM/;
/** Lines that are never products. */
const NON_ITEM_RE =
  /\b(TOPLAM|TOPKDV|KDV|ARA ?TOPLAM|SUB ?TOTAL|TOTAL|VAT|TAX|NAKIT|KREDI|BANKA KARTI|PAID BY|CARD PAYMENT|CREDIT CARD|DEBIT|CASH|CHANGE|PARA USTU|ODENEN|FIS NO|Z NO|EKU|MERSIS|VKN|VERGI|V\.?D\.?|TEL|FATURA|INVOICE|RECEIPT|INDIRIM|DISCOUNT|ONAY|PROVIZYON|TERMINAL|POS|BAKIYE|BALANCE|TESEKKUR|THANK)\b|\b(TARIH|SAAT|DATE|TIME)\s*:/;

const BRANDS = [
  "Samsung", "Apple", "Philips", "Lenovo", "Logitech", "Arçelik", "Beko", "Vestel", "Bosch", "Siemens", "LG", "Sony",
  "Xiaomi", "Huawei", "HP", "Dell", "Asus", "Acer", "Tefal", "Dyson", "Canon", "Nikon", "JBL", "Toshiba", "Grundig",
  "Profilo", "Altus", "Fakir", "Arzum", "Karaca", "Microsoft", "Nintendo", "Oppo", "Realme", "Casio", "Braun",
  "Rowenta", "Kenwood", "Delonghi", "De'Longhi", "Miele", "Electrolux", "Whirlpool", "Indesit", "Hoover", "Makita",
  "Michelin", "Bridgestone", "Pirelli", "Continental", "Goodyear", "Castrol", "Varta", "Monster", "Casper", "Honor",
  "Anker", "Baseus", "TP-Link", "Xbox", "PlayStation", "GoPro", "Garmin", "Fitbit", "Sinbo", "Kumtel", "Vestfrost",
];
const BRAND_BY_FOLD = new Map(BRANDS.map((b) => [fold(b), b]));

const CATEGORY_HINTS: [string, RegExp][] = [
  ["phone_tablet", /\b(TELEFON|CEP TEL|PHONE|SMARTPHONE|IPHONE|GALAXY|TABLET|IPAD)\b/],
  ["computer", /\b(LAPTOP|NOTEBOOK|BILGISAYAR|COMPUTER|MACBOOK|IDEAPAD|THINKPAD|MONITOR|MONITOR|PC|DESKTOP)\b/],
  ["home_appliance", /\b(BUZDOLABI|CAMASIR|BULASIK|MAKINE|MAKINESI|UTU|FIRIN|SUPURGE|KLIMA|KOMBI|DAVLUMBAZ|OCAK|MIKRODALGA|FRIDGE|WASHER|WASHING|DISHWASHER|OVEN|VACUUM|IRON|KETTLE|BLENDER|TOST|AIR ?FRYER|KAHVE MAK)\b/],
  ["automotive", /\b(LASTIK|AKU|MOTOR YAGI|FREN|BALATA|SILECEK|TIRE|TYRE|BRAKE|WIPER|ENGINE OIL|CAR )\b/],
  ["electronics", /\b(KABLO|SARJ|MOUSE|KLAVYE|KEYBOARD|KULAKLIK|HEADPHONE|EARBUDS|HOPARLOR|SPEAKER|TELEVIZYON|TV|KAMERA|CAMERA|POWERBANK|ADAPTOR|ADAPTER|SAAT|WATCH|CHARGER|CABLE)\b/],
];

// ---------------------------------------------------------------- field finders

function findStore(lines: string[]): string | null {
  const top = lines.slice(0, 6).filter((l) => l.trim());
  const usable = top.filter((l) => {
    const f = fold(l);
    if (letters(l) < 3) return false;
    if (/^[(\[]/.test(l.trim())) return false; // "(branch / note)"
    if (findDates(l, "9999-12-31").length) return false;
    if (/\b(CAD|CADDE|SOK|SOKAK|MAH|MAHALLE|BULVAR|BLV|NO ?:|STREET|ST\.|ROAD|AVENUE|TEL|V\.?D\.?|VKN|VERGI|MERSIS|WWW|HTTP)\b/.test(f)) return false;
    return true;
  });
  const company = usable.find((l) => /\b(A\.?S\.?|LTD|STI|SAN\.|TIC\.|MAGAZA|MARKET|STORE|SHOP|INC|GMBH|LLC)\b/.test(fold(l)));
  const pick = company ?? usable[0];
  return pick ? tidyCase(pick.trim().replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, "")) : null;
}

function findDate(lines: string[], today: string): string | null {
  for (const l of lines) {
    if (/\b(TARIH|DATE|TARH)\b/.test(fold(l))) {
      const d = findDates(l, today);
      if (d.length) return d[0];
    }
  }
  for (const l of lines) {
    const d = findDates(l, today);
    if (d.length) return d[0];
  }
  return null;
}

function findLabelledId(lines: string[], label: RegExp): string | null {
  for (const l of lines) {
    const f = fold(l);
    const m = f.match(label);
    if (!m) continue;
    const after = f.slice((m.index ?? 0) + m[0].length);
    const v = after.match(/^\s*(?:NO|NUMARASI|NUMBER|NUM|#)?\s*[:#.]?\s*([A-Z0-9][A-Z0-9\-/]{1,39})/);
    if (v && /\d/.test(v[1])) return v[1];
  }
  return null;
}

function findCurrency(text: string): string | null {
  const f = fold(text);
  if (/₺|\bTL\b|\bTRY\b/.test(f)) return "TRY";
  if (/£|\bGBP\b/.test(f)) return "GBP";
  if (/€|\bEUR\b|\bEURO\b/.test(f)) return "EUR";
  if (/\$|\bUSD\b/.test(f)) return "USD";
  if (/\b(TOPLAM|KDV|FIS NO|FATURA|TARIH)\b/.test(f)) return "TRY"; // Turkish receipt without symbol
  return null;
}

function findTotal(lines: string[]): { value: number | null; lineIndex: number } {
  let best: { value: number; lineIndex: number } | null = null;
  lines.forEach((l, i) => {
    const f = fold(l);
    if (!TOTAL_RE.test(f) || NOT_TOTAL_RE.test(f)) return;
    let amounts = findAmounts(l);
    if (!amounts.length && lines[i + 1]) amounts = findAmounts(lines[i + 1]);
    if (!amounts.length) return;
    const value = amounts[amounts.length - 1].value;
    if (!best || value > best.value) best = { value, lineIndex: i };
  });
  const b = best as { value: number; lineIndex: number } | null;
  return b ? b : { value: null, lineIndex: -1 };
}

function findWarrantyMonths(text: string): number | null {
  const m = fold(text).match(/(GARANTI|WARRANTY|GUARANTEE)[^0-9\n]{0,25}(\d{1,3})\s*(AY|MONTHS?|MO\b|YIL|SENE|YEARS?|YR)/);
  if (!m) return null;
  const n = Number(m[2]);
  const months = /^(YIL|SENE|YEAR|YR)/.test(m[3]) ? n * 12 : n;
  return months >= 1 && months <= 600 ? months : null;
}

// ---------------------------------------------------------------- items

const QTY_LINE_RE = /^\s*(\d+(?:[.,]\d+)?)\s*(AD|ADET|PCS|PC|KG|LT|ST)?\.?\s*[X×*]\s/i;

function cleanName(raw: string): string {
  return raw
    .replace(/[*#]+/g, " ")
    .replace(/%\s?\d{1,2}\b/g, " ") // VAT rate markers like %20
    .replace(/\s{2,}/g, " ")
    .replace(/^[^\p{L}\d]+|[^\p{L}\d)]+$/gu, "")
    .trim();
}

function describe(name: string): Pick<ExtractedItem, "brand" | "model" | "category"> {
  const words = name.split(/\s+/);
  let brand: string | null = null;
  let brandIdx = -1;
  words.forEach((w, i) => {
    const b = BRAND_BY_FOLD.get(fold(w.replace(/[^\p{L}\d'-]/gu, "")));
    if (b && !brand) {
      brand = b;
      brandIdx = i;
    }
  });
  const modelRe = /^(?=.*\p{L})(?=.*\d)[\p{L}\d-]{3,20}$/u;
  const after = brandIdx >= 0 ? words.slice(brandIdx + 1) : words;
  const model =
    after.find((w) => modelRe.test(w) && !/^\d+(GB|TB|MB|M|CM|MM|W|V|L|LT|KG|G|ML|INCH|")$/i.test(w) && !/^USB-?C$/i.test(w)) ?? null;
  const f = fold(name) + " ";
  const category = CATEGORY_HINTS.find(([, re]) => re.test(f))?.[0] ?? null;
  return { brand, model, category };
}

function findItems(lines: string[], totalIndex: number): ExtractedItem[] {
  // Items sit between the header (date / receipt number lines) and the total
  let start = 0;
  lines.forEach((l, i) => {
    if (i < (totalIndex >= 0 ? totalIndex : lines.length) && /\b(TARIH|DATE|FIS NO|RECEIPT|FATURA|INVOICE)\b|\b(SAAT|TIME)\s*:/.test(fold(l))) start = i + 1;
  });
  let end = totalIndex >= 0 ? totalIndex : lines.length;
  for (let i = start; i < end; i++) {
    if (NOT_TOTAL_RE.test(fold(lines[i])) || /\b(KDV|VAT)\b/.test(fold(lines[i]))) {
      end = i;
      break;
    }
  }

  const items: ExtractedItem[] = [];
  let pending: string | null = null;

  for (let i = start; i < end; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const f = fold(line);
    if (NON_ITEM_RE.test(f) || /^[-=_*.\s]+$/.test(line)) {
      pending = null;
      continue;
    }
    const amounts = findAmounts(line);
    const qty = line.match(QTY_LINE_RE);

    if (qty && amounts.length && pending) {
      // "1 AD X 24.999,00     *24.999,00" under the product name
      const quantity = Number(qty[1].replace(",", "."));
      const lineTotal = amounts[amounts.length - 1].value;
      const unitPrice = amounts.length > 1 ? amounts[0].value : quantity ? lineTotal / quantity : null;
      const name = tidyCase(cleanName(pending));
      if (letters(name) >= 2)
        items.push({ name, ...describe(name), quantity, unitPrice, lineTotal, sourceLine: `${pending.trim()} / ${line.trim()}` });
      pending = null;
      continue;
    }

    if (amounts.length) {
      // "PRODUCT NAME  %20   *1.849,90" on one line
      const namePart = cleanName(line.slice(0, amounts[0].index).replace(QTY_LINE_RE, ""));
      if (letters(namePart) >= 2) {
        const qtyInName = line.match(/\b(\d+)\s*(AD|ADET|X)\b/i);
        const quantity = qtyInName ? Number(qtyInName[1]) : null;
        const lineTotal = amounts[amounts.length - 1].value;
        const name = tidyCase(namePart);
        items.push({
          name,
          ...describe(name),
          quantity,
          unitPrice: amounts.length > 1 ? amounts[0].value : quantity === 1 ? lineTotal : null,
          lineTotal,
          sourceLine: line.trim(),
        });
      }
      pending = null;
      continue;
    }

    if (letters(line) >= 2) pending = line; // a name line; its price follows on the next line
  }
  return items;
}

// ---------------------------------------------------------------- main

export function extractReceipt(text: string, today = new Date().toISOString().slice(0, 10)): ExtractedReceipt {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.replace(/\t/g, "  ").trimEnd());
  const total = findTotal(lines);
  return {
    storeName: findStore(lines),
    purchaseDate: findDate(lines, today),
    invoiceNumber: findLabelledId(lines, /\b(FATURA|INVOICE|E-?ARSIV|BELGE)\b/),
    receiptNumber: findLabelledId(lines, /\b(FIS|RECEIPT|BILL)\b/),
    currency: findCurrency(text),
    total: total.value,
    warrantyMonths: findWarrantyMonths(text),
    items: findItems(lines, total.lineIndex),
  };
}

/** True when the text looks like something was actually read. */
export function looksReadable(text: string, confidence: number): boolean {
  return letters(text) >= 15 && confidence >= 35;
}
