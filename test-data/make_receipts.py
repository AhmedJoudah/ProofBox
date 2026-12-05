"""Generates fictional sample receipts for testing upload and (later) OCR.

All stores, numbers and items are invented. Every receipt is stamped
"SAMPLE / ÖRNEKTİR" so it can never pass as a real document.

Run:  python test-data/make_receipts.py
"""
from pathlib import Path

import matplotlib
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).parent / "receipts"
FONT_DIR = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
MONO = str(FONT_DIR / "DejaVuSansMono.ttf")
MONO_BOLD = str(FONT_DIR / "DejaVuSansMono-Bold.ttf")
W = 760


def render(lines, path, title_lines=2):
    body = ImageFont.truetype(MONO, 26)
    bold = ImageFont.truetype(MONO_BOLD, 30)
    line_h = 38
    h = 80 + line_h * len(lines) + 140
    img = Image.new("RGB", (W, h), "white")
    d = ImageDraw.Draw(img)
    y = 50
    for i, line in enumerate(lines):
        font = bold if i < title_lines or line.startswith("!") else body
        text = line.lstrip("!")
        if text.startswith("^"):  # centred
            text = text[1:]
            x = (W - d.textlength(text, font=font)) / 2
        else:
            x = 40
        d.text((x, y), text, fill="black", font=font)
        y += line_h

    # red "SAMPLE" band below the text (kept apart so it does not disturb OCR)
    y += 20
    d.rectangle((30, y, W - 30, y + 60), outline=(200, 30, 30), width=3)
    sfont = ImageFont.truetype(MONO_BOLD, 30)
    label = "SAMPLE / ÖRNEKTİR - NOT A REAL RECEIPT"
    d.text(((W - d.textlength(label, font=sfont)) / 2, y + 12), label, fill=(200, 30, 30), font=sfont)

    OUT.mkdir(parents=True, exist_ok=True)
    img.save(path)
    return path


def lr(left, right, width=40):
    return left + " " * max(1, width - len(left) - len(right)) + right


turkish = [
    "^ÖRNEK ELEKTRONİK A.Ş.",
    "^(KURGUSAL MAĞAZA - TEST)",
    "^Atatürk Cad. No:12 Çankaya/ANKARA",
    "^V.D. Test VD  VKN 0000000000",
    "",
    lr("TARİH: 14.03.2025", "SAAT: 15:42"),
    lr("FİŞ NO: 0042", "Z NO: 0187"),
    "FATURA NO: TST2025000001234",
    "-" * 40,
    "SAMSUNG BUZDOLABI RB34",
    lr("  1 AD X 24.999,00", "*24.999,00"),
    "PHILIPS ÜTÜ GC2675",
    lr("  1 AD X 1.849,90", "*1.849,90"),
    "USB-C ŞARJ KABLOSU 1M",
    lr("  2 AD X 149,50", "*299,00"),
    "-" * 40,
    lr("TOPKDV", "*4.524,48"),
    lr("!TOPLAM", "*27.147,90"),
    lr("KREDİ KARTI", "*27.147,90"),
    "-" * 40,
    "GARANTİ SÜRESİ: 24 AY (BUZDOLABI, ÜTÜ)",
    "^TEŞEKKÜR EDERİZ",
    "^MERSİS NO: 0000000000000000",
]

english = [
    "^SAMPLE TECH STORE LTD",
    "^(FICTIONAL SHOP - FOR TESTING)",
    "^221 Example Street, Testville",
    "",
    lr("Date: 02/09/2024", "Time: 11:08"),
    "Receipt #: R-77810",
    "Invoice No: INV-2024-55120",
    "-" * 40,
    "Lenovo IdeaPad Slim 5 Laptop",
    lr("  1 x 749.99", "749.99"),
    "Logitech M185 Wireless Mouse",
    lr("  1 x 19.99", "19.99"),
    "-" * 40,
    lr("Subtotal", "769.98"),
    lr("VAT 20%", "153.99"),
    lr("!TOTAL GBP", "923.97"),
    lr("Paid by card", "923.97"),
    "-" * 40,
    "Warranty: 12 months manufacturer",
    "^Thank you for shopping with us",
]

if __name__ == "__main__":
    a = render(turkish, OUT / "sample-receipt-tr.png")
    b = render(english, OUT / "sample-receipt-en.png")
    # PDF version of the Turkish one, to test PDF upload
    pdf = OUT / "sample-receipt-tr.pdf"
    Image.open(a).convert("RGB").save(pdf, "PDF", resolution=150)
    for p in (a, b, pdf):
        print(p)
