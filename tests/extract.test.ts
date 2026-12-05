// Unit tests for the receipt extraction logic. Run: npm test
// The two big fixtures are REAL Tesseract.js output of test-data/receipts/*.png.
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractReceipt, findAmounts, findDates, looksReadable, tidyCase } from "../src/lib/ocr/extract.ts";

const TODAY = "2026-12-05";

const OCR_TR = `ÖRNEK ELEKTRONİK A.Ş.
(KURGUSAL MAĞAZA - TEST)
Atatürk Cad. No:12 Çankaya/ANKARA
V.D. Test VD VKN 0000000000

TARİH: 14.03.2025            SAAT: 15:42
FİŞ NO: 0042                  Z NO: 0187
FATURA NO: TST2025000001234

SAMSUNG BUZDOLABI RB34

1 AD X 24.999,00            *24.999,00
PHILIPS ÜTÜ GC2675

1 AD X 1.849,90              *1.849,90
USB-C ŞARJ KABLOSU 1M

2 AD X 149,50                  *299,00
TOPKDV                         *4,524,48
TOPLAM                       *27.147,90
KREDI KARTI                   *27.147,90

GARANTİ SÜRESİ: 24 AY (BUZDOLABI, ÜTÜ)
TEŞEKKÜR EDERİZ
MERSİS NO: 0000000000000000

SAMPLE / ÖRNEKTİR - NOT A REAL RECEIPT`;

const OCR_EN = `SAMPLE TECH STORE LTD
(FICTIONAL SHOP - FOR TESTING)
221 Example Street, Testville

Date: 02/09/2024             Time: 11:08
Receipt #: R-77810
Invoice No: INV-2024-55120

Lenovo IdeaPad Slim 5 Laptop

1 x 749.99                      749.99
Logitech M185 Wireless Mouse

1 x 19.99                        19.99
Subtotal                          769.98
VAT 20%                           153.99
TOTAL GBP                        923.97
Paid by card                      923.97

Warranty: 12 months manufacturer
Thank you for shopping with us

SAMPLE / ÖRNEKTİR - NOT A REAL RECEIPT`;

test("Turkish receipt: header fields", () => {
  const r = extractReceipt(OCR_TR, TODAY);
  assert.equal(r.storeName, "Örnek Elektronik A.Ş.");
  assert.equal(r.purchaseDate, "2025-03-14");
  assert.equal(r.invoiceNumber, "TST2025000001234");
  assert.equal(r.receiptNumber, "0042");
  assert.equal(r.currency, "TRY");
  assert.equal(r.total, 27147.9); // not TOPKDV, not the card line
  assert.equal(r.warrantyMonths, 24);
});

test("Turkish receipt: three items with prices, brand and model", () => {
  const r = extractReceipt(OCR_TR, TODAY);
  assert.equal(r.items.length, 3);
  const [fridge, iron, cable] = r.items;
  assert.equal(fridge.name, "Samsung Buzdolabı RB34");
  assert.equal(fridge.brand, "Samsung");
  assert.equal(fridge.model, "RB34");
  assert.equal(fridge.lineTotal, 24999);
  assert.equal(fridge.category, "home_appliance");
  assert.equal(iron.brand, "Philips");
  assert.equal(iron.model, "GC2675");
  assert.equal(iron.lineTotal, 1849.9);
  assert.equal(cable.quantity, 2);
  assert.equal(cable.unitPrice, 149.5);
  assert.equal(cable.lineTotal, 299);
  assert.equal(cable.model, null); // "1M" is a length, not a model
  assert.equal(cable.category, "electronics");
});

test("English receipt", () => {
  const r = extractReceipt(OCR_EN, TODAY);
  assert.equal(r.storeName, "Sample Tech Store LTD");
  assert.equal(r.purchaseDate, "2024-09-02"); // dd/mm/yyyy
  assert.equal(r.invoiceNumber, "INV-2024-55120");
  assert.equal(r.receiptNumber, "R-77810");
  assert.equal(r.currency, "GBP");
  assert.equal(r.total, 923.97); // not the subtotal
  assert.equal(r.warrantyMonths, 12);
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].brand, "Lenovo");
  assert.equal(r.items[0].lineTotal, 749.99);
  assert.equal(r.items[0].category, "computer");
  assert.equal(r.items[1].brand, "Logitech");
  assert.equal(r.items[1].model, "M185");
});

test("single-line items with VAT marker", () => {
  const r = extractReceipt(
    `BEYAZ MARKET\nTARİH: 01.02.2026\nARÇELİK KETTLE K3300   %20   *899,90\nPİL AA 4LÜ   %20   *79,50\nTOPLAM   *979,40`,
    TODAY
  );
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].brand, "Arçelik");
  assert.equal(r.items[0].model, "K3300");
  assert.equal(r.items[0].lineTotal, 899.9);
  assert.equal(r.total, 979.4);
});

test("does not invent: missing fields stay null", () => {
  const r = extractReceipt("SOME SHOP\nThank you\n", TODAY);
  assert.equal(r.purchaseDate, null);
  assert.equal(r.total, null);
  assert.equal(r.invoiceNumber, null);
  assert.equal(r.warrantyMonths, null);
  assert.equal(r.currency, null);
  assert.deepEqual(r.items, []);
});

test("numbers that are not prices are ignored", () => {
  assert.deepEqual(findAmounts("TEL 0312 555 12 34"), []);
  assert.deepEqual(findAmounts("VKN 1234567890"), []);
  assert.deepEqual(findAmounts("TARİH 14.03.2025"), []);
  assert.deepEqual(findAmounts("KDV %20"), []);
  assert.deepEqual(findAmounts("SAAT 15:42"), []);
  assert.deepEqual(findAmounts("*1.849,90").map((a) => a.value), [1849.9]);
  assert.deepEqual(findAmounts("1,234.56").map((a) => a.value), [1234.56]);
});

test("dates: formats, validity, no future dates", () => {
  assert.deepEqual(findDates("14.03.2025", TODAY), ["2025-03-14"]);
  assert.deepEqual(findDates("14/03/25", TODAY), ["2025-03-14"]);
  assert.deepEqual(findDates("2025-03-14", TODAY), ["2025-03-14"]);
  assert.deepEqual(findDates("12/31/2024", TODAY), ["2024-12-31"]); // US order only when dd.mm is impossible
  assert.deepEqual(findDates("14 Mart 2025", TODAY), ["2025-03-14"]);
  assert.deepEqual(findDates("2 Sep 2024", TODAY), ["2024-09-02"]);
  assert.deepEqual(findDates("31.02.2025", TODAY), []); // no 31 February
  assert.deepEqual(findDates("01.01.2030", TODAY), []); // future
});

test("warranty in years", () => {
  assert.equal(extractReceipt("GARANTİ: 2 YIL\nTOPLAM *10,00", TODAY).warrantyMonths, 24);
});

test("unreadable text is detected", () => {
  assert.equal(looksReadable("~~ ;: ..", 20), false);
  assert.equal(looksReadable(OCR_TR, 91), true);
});

test("tidyCase keeps codes and acronyms", () => {
  assert.equal(tidyCase("USB-C ŞARJ KABLOSU 1M"), "USB-C Şarj Kablosu 1M");
  assert.equal(tidyCase("Already Mixed"), "Already Mixed");
});
