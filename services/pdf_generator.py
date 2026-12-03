"""
DVoice V4.0 Production Document PDF Generator
Generates pixel-perfect PDFs matching exact V30 specifications for:
1. Invoices (Tax & Regular) - A4
2. Delivery Challans - A5
3. Client Statements of Account - A4
4. 12-Up (3x4 Grid) Design Artwork Proof Sheets - A4
"""

import sys
import os

_this_dir = os.path.dirname(os.path.abspath(__file__))
_parent_dir = os.path.dirname(_this_dir)
if _this_dir not in sys.path:
    sys.path.insert(0, _this_dir)
if _parent_dir not in sys.path:
    sys.path.insert(0, _parent_dir)

import json
import re
import sqlite3
from pathlib import Path
from datetime import datetime
from reportlab.lib import colors as r_colors
from reportlab.lib.pagesizes import A4, A5
from reportlab.lib.units import mm
from reportlab.platypus import Table, TableStyle
from reportlab.pdfgen import canvas
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.lib.utils import ImageReader
from PIL import Image as PILImage

try:
    from svglib.svglib import svg2rlg
    from reportlab.graphics import renderPDF
except ImportError:
    svg2rlg = None
    renderPDF = None

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent


def _resolve_db_path() -> Path:
    env_db = (os.environ.get("PRINTFLOW_DB_PATH") or os.environ.get("DVOICE_DB_PATH") or "").strip()
    if env_db:
        return Path(env_db)
    local_db = ROOT_DIR / "printflow.db"
    if local_db.exists():
        return local_db
    appdata = os.environ.get("LOCALAPPDATA", "").strip()
    if appdata:
        return Path(appdata) / "Garvi Screen Printing" / "printflow.db"
    return local_db


DB_PATH = _resolve_db_path()

# Register NT-Marley font with robust fallbacks
REPORTLAB_FONT = "Helvetica"
FONT_CANDIDATES = [
    ROOT_DIR / "Fonts" / "NT-Marley-Regular.ttf",
    ROOT_DIR / "Fonts" / "NT-Marley-Medium.ttf",
    ROOT_DIR / "Fonts" / "NT-Marley-Bold.ttf",
    ROOT_DIR.parent / "V30" / "assets" / "fonts" / "NT-Marley-Regular.ttf",
    ROOT_DIR.parent / "V30" / "assets" / "fonts" / "NT-Marley-Medium.ttf",
    ROOT_DIR.parent / "Fonts" / "NT-Marley-Regular.ttf",
    ROOT_DIR.parent / "Fonts" / "NT-Marley-Medium.ttf",
    r"C:\Windows\Fonts\NT-Marley-Regular.ttf",
    r"C:\Windows\Fonts\NTMarley-Regular.ttf",
    r"C:\Users\Aadava\AppData\Local\Microsoft\Windows\Fonts\NT-Marley-Regular.ttf",
]

for fc in FONT_CANDIDATES:
    if os.path.exists(fc):
        try:
            pdfmetrics.registerFont(TTFont("NTMarley", str(fc)))
            REPORTLAB_FONT = "NTMarley"
            break
        except Exception:
            pass


def get_db_connection():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def get_settings():
    conn = get_db_connection()
    c = conn.cursor()
    try:
        c.execute("""
            SELECT invoice_pdf, statements, design_pdf, design_path,
                   COALESCE(pdf_generation, 'No'),
                   COALESCE(invoice_name, 'Invoice'),
                   COALESCE(template_choice, 'Main')
            FROM settings LIMIT 1
        """)
        row = c.fetchone()
    except Exception:
        c.execute("""
            SELECT invoice_pdf, statements, design_pdf, design_path,
                   COALESCE(pdf_generation, 'No'),
                   COALESCE(invoice_name, 'Invoice'),
                   'Main'
            FROM settings LIMIT 1
        """)
        row = c.fetchone()
    conn.close()
    if row:
        return {
            "invoice_pdf": row[0] or "D:/My Invoices/pdf",
            "statements": row[1] or "D:/My Invoices/statements",
            "design_pdf": row[2] or "D:/My Invoices/designs_pdf",
            "design_path": row[3] or "D:/My Invoices/designs",
            "pdf_generation": (row[4] or "No").strip(),
            "invoice_name": (row[5] or "Invoice").strip(),
            "template_choice": (row[6] or "Main").strip(),
        }
    return {
        "invoice_pdf": "D:/My Invoices/pdf",
        "statements": "D:/My Invoices/statements",
        "design_pdf": "D:/My Invoices/designs_pdf",
        "design_path": "D:/My Invoices/designs",
        "pdf_generation": "No",
        "invoice_name": "Invoice",
        "template_choice": "Main",
    }


INDIAN_STATE_CODES = {
    "JAMMU AND KASHMIR": ("JK", "01"), "JAMMU & KASHMIR": ("JK", "01"), "JK": ("JK", "01"),
    "HIMACHAL PRADESH": ("HP", "02"), "HP": ("HP", "02"),
    "PUNJAB": ("PB", "03"), "PB": ("PB", "03"),
    "CHANDIGARH": ("CH", "04"), "CH": ("CH", "04"),
    "UTTARAKHAND": ("UK", "05"), "UK": ("UK", "05"),
    "HARYANA": ("HR", "06"), "HR": ("HR", "06"),
    "DELHI": ("DL", "07"), "DL": ("DL", "07"),
    "RAJASTHAN": ("RJ", "08"), "RJ": ("RJ", "08"),
    "UTTAR PRADESH": ("UP", "09"), "UP": ("UP", "09"),
    "BIHAR": ("BR", "10"), "BR": ("BR", "10"),
    "SIKKIM": ("SK", "11"), "SK": ("SK", "11"),
    "ARUNACHAL PRADESH": ("AR", "12"), "AR": ("AR", "12"),
    "NAGALAND": ("NL", "13"), "NL": ("NL", "13"),
    "MANIPUR": ("MN", "14"), "MN": ("MN", "14"),
    "MIZORAM": ("MZ", "15"), "MZ": ("MZ", "15"),
    "TRIPURA": ("TR", "16"), "TR": ("TR", "16"),
    "MEGHALAYA": ("ML", "17"), "ML": ("ML", "17"),
    "ASSAM": ("AS", "18"), "AS": ("AS", "18"),
    "WEST BENGAL": ("WB", "19"), "WB": ("WB", "19"),
    "JHARKHAND": ("JH", "20"), "JH": ("JH", "20"),
    "ODISHA": ("OR", "21"), "ORISSA": ("OR", "21"), "OR": ("OR", "21"),
    "CHHATTISGARH": ("CG", "22"), "CG": ("CG", "22"),
    "MADHYA PRADESH": ("MP", "23"), "MP": ("MP", "23"),
    "GUJARAT": ("GJ", "24"), "GJ": ("GJ", "24"),
    "DAMAN AND DIU": ("DD", "25"), "DD": ("DD", "25"),
    "DADRA AND NAGAR HAVELI": ("DN", "26"), "DN": ("DN", "26"),
    "MAHARASHTRA": ("MH", "27"), "MH": ("MH", "27"),
    "KARNATAKA": ("KA", "29"), "KA": ("KA", "29"),
    "GOA": ("GA", "30"), "GA": ("GA", "30"),
    "LAKSHADWEEP": ("LD", "31"), "LD": ("LD", "31"),
    "KERALA": ("KL", "32"), "KL": ("KL", "32"),
    "TAMIL NADU": ("TN", "33"), "TAMILNADU": ("TN", "33"), "TN": ("TN", "33"),
    "PUDUCHERRY": ("PY", "34"), "PONDICHERRY": ("PY", "34"), "PY": ("PY", "34"),
    "ANDAMAN AND NICOBAR": ("AN", "35"), "ANDAMAN & NICOBAR": ("AN", "35"), "AN": ("AN", "35"),
    "TELANGANA": ("TS", "36"), "TS": ("TS", "36"),
    "ANDHRA PRADESH": ("AP", "37"), "AP": ("AP", "37"),
    "LADAKH": ("LA", "38"), "LA": ("LA", "38"),
}


def format_indian_state_code(state_str: str, gstn: str = "") -> str:
    raw = str(state_str or "").strip()
    if not raw:
        return ""
    m = re.match(r"^\s*([A-Za-z\s.&]+?)\s*\(\s*(\d{2})\s*\)\s*$", raw)
    if m:
        name_part, code_part = m.group(1).strip().upper(), m.group(2)
        abbr = INDIAN_STATE_CODES.get(name_part, (name_part[:2] if len(name_part) <= 3 else raw.split()[0][:2].upper(), code_part))[0]
        return f"{abbr}({code_part})"
    cleaned = re.sub(r"[^A-Za-z\s&]", " ", raw).strip().upper()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if cleaned in INDIAN_STATE_CODES:
        abbr, code = INDIAN_STATE_CODES[cleaned]
        return f"{abbr}({code})"
    gst_clean = str(gstn or "").strip()
    if len(gst_clean) >= 2 and gst_clean[:2].isdigit():
        abbr = cleaned[:2] if len(cleaned) >= 2 else "TN"
        return f"{abbr}({gst_clean[:2]})"
    return raw


def format_client_address_lines(client: dict) -> list:
    dno = str(client.get("dno") or "").strip().rstrip(",")
    street = str(client.get("street") or "").strip().rstrip(",")
    area = str(client.get("area") or "").strip().rstrip(",")
    legacy_addr = str(client.get("address") or "").strip()
    city = str(client.get("city") or "").strip()
    pin = str(client.get("pincode") or "").strip()
    state_fmt = format_indian_state_code(client.get("state") or "", client.get("gstn") or "")

    lines = []
    if dno or street or area:
        if dno:
            lines.append(f"{dno},")
        if street:
            lines.append(f"{street},")
        if area:
            lines.append(f"{area},")
    elif legacy_addr:
        parts = [p.strip().rstrip(",") for p in legacy_addr.split(",") if p.strip()]
        for p in parts[:3]:
            lines.append(f"{p},")

    city_pin = " - ".join([x for x in (city, pin) if x])
    if pin and city_pin:
        city_pin = f"{city_pin}."
    last_line = " ".join([x for x in (city_pin, state_fmt) if x]).strip()
    if last_line:
        lines.append(last_line)
    return lines[:4]


def format_rate(rate_val) -> str:
    try:
        r = float(rate_val or 0.0)
        if r.is_integer():
            return str(int(r))
        return f"{r:.2f}"
    except (ValueError, TypeError):
        return str(rate_val or "")


def format_dd_mm_yyyy(date_str) -> str:
    if not date_str:
        return ""
    raw = str(date_str).strip()
    try:
        if "-" in raw:
            parts = raw.split("-")
            if len(parts) == 3:
                if len(parts[0]) == 4: # YYYY-MM-DD
                    return f"{parts[2]}-{parts[1]}-{parts[0]}"
                elif len(parts[2]) == 4: # DD-MM-YYYY
                    return f"{parts[0]}-{parts[1]}-{parts[2]}"
                elif len(parts[2]) == 2: # DD-MM-YY -> DD-MM-20YY
                    return f"{parts[0]}-{parts[1]}-20{parts[2]}"
    except Exception:
        pass
    return raw


def draw_logo_in_box(cnv, logo_path: str, box_x: float, box_y: float, box_w: float, box_h: float, center_in_box: bool = True) -> bool:
    """Draws a company logo (PNG/JPG/SVG) inside the target box without modifying the source file or inverting vectors/alpha."""
    resolved = None
    if logo_path:
        p = Path(logo_path)
        if not p.is_absolute():
            p = ROOT_DIR / p
        if p.exists():
            resolved = str(p)
    if not resolved:
        fallback_logo = ROOT_DIR / "assets" / "images" / "glogo.png"
        if fallback_logo.exists():
            resolved = str(fallback_logo)
    if not resolved:
        return False
    logo_path = resolved
    try:
        img = None
        if logo_path.lower().endswith(".svg"):
            # Rasterize SVG in memory via MuPDF to avoid svg2rlg winding-rule color inversions
            try:
                import fitz
                import io
                doc = fitz.open(logo_path)
                page = doc.load_page(0)
                pix = page.get_pixmap(dpi=300, alpha=True)
                img = PILImage.open(io.BytesIO(pix.tobytes("png")))
                doc.close()
            except Exception:
                img = None

            if img is None and svg2rlg and renderPDF:
                drawing = svg2rlg(logo_path)
                sf = min(box_w / drawing.width, box_h / drawing.height)
                drawing.width *= sf
                drawing.height *= sf
                drawing.scale(sf, sf)
                pos_x = box_x + ((box_w - drawing.width) / 2 if center_in_box else 0)
                pos_y = box_y + ((box_h - drawing.height) / 2 if center_in_box else 0)
                renderPDF.draw(drawing, cnv, pos_x, pos_y)
                return True
        else:
            img = PILImage.open(logo_path)

        if img is None:
            return False

        if img.mode in ("P", "LA"):
            img = img.convert("RGBA")
        elif img.mode in ("CMYK", "1", "L"):
            img = img.convert("RGB")

        w, h = img.size
        if w <= 0 or h <= 0:
            return False
        sf = min(box_w / w, box_h / h)
        nw, nh = w * sf, h * sf
        pos_x = box_x + ((box_w - nw) / 2 if center_in_box else 0)
        pos_y = box_y + ((box_h - nh) / 2 if center_in_box else 0)
        cnv.drawImage(ImageReader(img), pos_x, pos_y, width=nw, height=nh, mask="auto")
        return True
    except Exception:
        return False


# ==========================================
# 1. INVOICE GENERATOR (A4)
# ==========================================
def generate_invoice_pdf(invoice_id: int, out_path: str = None, template_override: str = None) -> str:
    conn = get_db_connection()
    c = conn.cursor()

    c.execute("SELECT * FROM invoices WHERE id = ? OR invoice_no = ?", (invoice_id, str(invoice_id)))
    inv_row = c.fetchone()
    if not inv_row:
        conn.close()
        raise ValueError(f"Invoice #{invoice_id} not found.")
    inv = dict(inv_row)

    c.execute("""
        SELECT * FROM invoice_items
        WHERE invoice_id = ?
        ORDER BY item_order ASC, id ASC
    """, (inv["id"],))
    items = [dict(r) for r in c.fetchall()]

    c.execute("SELECT * FROM clients WHERE client_name = ?", (inv.get("client_name"),))
    client_row = c.fetchone()
    client = dict(client_row) if client_row else {}

    # Profile lookup
    inv_type = str(inv.get("invoice_type") or "REGULAR").upper()
    gstn = (client.get("gstn") or "").strip()
    is_tax = (inv_type == "TAX") or (gstn and gstn.lower() not in ("non gst", "nongst", "none", "-"))
    profile_type = "Tax Invoice" if is_tax else "Regular Invoice"

    c.execute("""
        SELECT logo, company, add1, add2, city, phone_no, email, gst, bank, ac_no, ac_name, ifsc, upi, hsn
        FROM profile WHERE profile = ?
    """, (profile_type,))
    prof_row = c.fetchone()
    conn.close()

    prof = dict(prof_row) if prof_row else {
        "company": "GARVI SCREEN PRINTING",
        "add1": "",
        "add2": "",
        "city": "Tirupur",
        "phone_no": "",
        "email": "",
        "gst": "",
        "bank": "",
        "ac_no": "",
        "ac_name": "Garvi Screen Printing",
        "ifsc": "",
        "upi": "",
        "hsn": "998912"
    }

    settings = get_settings()
    inv_no = str(inv.get("invoice_no", "10000")).strip()
    c_short = (inv.get("client_name") or "client").split()[0]
    safe_name = "".join(c for c in f"{inv_no}_{c_short}" if c.isalnum() or c in ('_', '-'))

    if out_path:
        target_path = Path(out_path)
    else:
        out_dir = Path(settings["invoice_pdf"]) / "invoices"
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            out_dir = ROOT_DIR / "invoices"
            out_dir.mkdir(parents=True, exist_ok=True)
        target_path = out_dir / f"Invoice_{safe_name}.pdf"

    effective_template = (template_override or settings.get("template_choice") or "Main").strip()
    is_content_only = effective_template.lower() == "content only"
    doc_kind = str(inv.get("doc_kind") or "").strip()
    inv_name_pref = (settings.get("invoice_name") or "Invoice").strip().lower()
    inv_word = "Bill" if "bill" in inv_name_pref else "Invoice"
    inv_title = doc_kind if doc_kind else (f"Tax {inv_word}" if is_tax else inv_word)

    cnv = canvas.Canvas(str(target_path), pagesize=A4)
    cnv.setTitle(f"{inv_title} #{inv_no}")

    company_name = prof.get("company") or "GARVI SCREEN PRINTING"

    if not is_content_only:
        # Draw Outer Border & Dividers
        cnv.setLineWidth(1)
        cnv.rect(42, 46, 510, 749)
        cnv.rect(42, 639, 510, 19, fill=1) # Table header bar

        cnv.line(42, 724, 552, 724)
        cnv.line(42, 209, 552, 209)
        cnv.line(42, 121, 552, 121)
        cnv.line(379, 193, 552, 193)
        cnv.line(379, 137, 552, 137)

        # Table vertical dividers
        cnv.line(76, 209, 76, 640)
        cnv.line(276, 209, 276, 640)
        cnv.line(325, 209, 325, 640)
        cnv.line(379, 121, 379, 640)
        cnv.line(448, 209, 448, 640)
        cnv.line(470, 209, 470, 640)
        cnv.line(499, 209, 499, 640)
        cnv.line(155, 731, 155, 788)

        # Company Logo
        logo_path = prof.get("logo") or ""
        draw_logo_in_box(cnv, logo_path, 75, 745, 45, 45, center_in_box=False)

        cnv.setFont(REPORTLAB_FONT, 11)
        if company_name:
            cnv.drawString(98 - (stringWidth(company_name, REPORTLAB_FONT, 11) / 2), 729, company_name)

        # Company Details
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(164, 777, str(prof.get("add1") or ""))
        cnv.drawString(164, 762, f"{prof.get('add2') or ''}, {prof.get('city') or ''}".strip(", "))
        cnv.drawString(164, 748, str(prof.get("phone_no") or ""))
        cnv.drawString(164, 734, str(prof.get("email") or ""))

        # Header Top Right
        cnv.setFont(REPORTLAB_FONT, 14)
        cnv.drawString(538 - stringWidth(inv_title, REPORTLAB_FONT, 14), 778, inv_title)

        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(425, 762, "Date : ")
        cnv.drawString(425, 747, f"{inv_word} No : ")

    cnv.setFont(REPORTLAB_FONT, 9)
    date_display = format_dd_mm_yyyy(inv.get("date"))
    cnv.drawString(538 - stringWidth(date_display, REPORTLAB_FONT, 9), 762, date_display)

    cnv.setFont(REPORTLAB_FONT, 11)
    cnv.drawString(538 - stringWidth(inv_no, REPORTLAB_FONT, 11), 747, inv_no)

    if not is_content_only and is_tax and prof.get("gst"):
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(425, 731, "GSTN : ")
        cnv.drawString(538 - stringWidth(prof["gst"], REPORTLAB_FONT, 9), 731, prof["gst"])

    # Client Info
    if not is_content_only:
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(52, 709, "To :")
    client_name = inv.get("client_name") or ""
    cnv.setFont(REPORTLAB_FONT, 15)
    cnv.drawString(79, 699, client_name)

    if is_tax and gstn:
        cnv.setFont(REPORTLAB_FONT, 9)
        if not is_content_only:
            cnv.drawString(79, 680, "GSTN:")
        cnv.drawString(79 + stringWidth("GSTN:", REPORTLAB_FONT, 9) + 5, 680, gstn)

    addr_lines = format_client_address_lines(client)
    addr_ys = [709, 696, 683, 670]
    cnv.setFont(REPORTLAB_FONT, 9)
    for idx_line, line_txt in enumerate(addr_lines[:4]):
        cnv.drawString(538 - stringWidth(line_txt, REPORTLAB_FONT, 9), addr_ys[idx_line], line_txt)

    if not is_content_only:
        # Table Header (White on Black)
        cnv.setFillColor(r_colors.white)
        cnv.setFont(REPORTLAB_FONT, 9.5)
        cnv.drawString(55, 646, "DC")
        cnv.drawString(147, 646, "File Name")
        cnv.drawString(285, 646, "Details")
        cnv.drawString(335, 646, "Format")
        cnv.drawString(404, 646, "Size")
        cnv.drawString(450, 646, "Col")
        cnv.drawString(473, 646, "Rate")
        cnv.drawString(507, 646, "Amount")

    # Table Items
    table_rows = []
    last_dc = None
    for it in items:
        raw_dc = str(it.get("dc_no") or "").strip()
        dc_val = raw_dc if (raw_dc and raw_dc != last_dc) else ""
        if raw_dc:
            last_dc = raw_dc
        fn_val = str(it.get("file_name") or "").strip()
        det_val = str(it.get("print_position") or it.get("details") or "").strip()
        fmt_val = str(it.get("print_method") or it.get("format_name") or "").strip()
        qty_val = int(it.get("qty") or 0)
        if qty_val > 0:
            w_val = f"{qty_val} pcs"
            x_val = ""
            h_val = str(it.get("garment_type") or "")
            rate_val = format_rate(it.get("piece_rate") or it.get("rate"))
        else:
            w_val = str(it.get("size_w") or "")
            h_val = str(it.get("size_h") or "")
            x_val = "X" if (w_val and h_val) else ""
            rate_val = format_rate(it.get("rate"))
        col_val = str(it.get("color") or "")
        amt = float(it.get("amount") or 0.0)
        amt_val = f"{amt:.2f}"
        table_rows.append([dc_val, fn_val, det_val, fmt_val, w_val, x_val, h_val, col_val, rate_val, amt_val])

    if not table_rows:
        table_rows.append(["", "", "", "", "", "", "", "", "", ""])

    col_widths = [34, 199, 49, 54, 27, 15, 27, 22, 29, 53]
    tbl = Table(table_rows, colWidths=col_widths)
    tbl.setStyle(TableStyle([
        ('ALIGN', (0, 0), (0, -1), 'CENTER'),
        ('ALIGN', (1, 0), (1, -1), 'LEFT'),
        ('ALIGN', (2, 0), (7, -1), 'CENTER'),
        ('ALIGN', (8, 0), (9, -1), 'RIGHT'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('FONTSIZE', (0, 0), (-1, -1), 9.5),
        ('FONTNAME', (0, 0), (-1, -1), REPORTLAB_FONT)
    ]))
    tbl.wrapOn(cnv, 0, 0)
    tbl.drawOn(cnv, 42, 639 - tbl._height)

    cnv.setFillColor(r_colors.black)
    if not is_content_only:
        # Bank Details
        cnv.setFont(REPORTLAB_FONT, 9.5)
        cnv.drawString(52, 195, "Bank Details:")
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(66, 182, "Bank: ")
        cnv.drawString(66, 170, "Name: ")
        cnv.drawString(66, 157, "A/c: ")
        cnv.drawString(66, 145, "IFSC: ")
        cnv.drawString(66, 132, "UPI: ")

        cnv.drawString(100, 182, str(prof.get("bank") or ""))
        cnv.drawString(100, 170, str(prof.get("ac_name") or ""))
        cnv.drawString(100, 157, str(prof.get("ac_no") or ""))
        cnv.drawString(100, 145, str(prof.get("ifsc") or ""))
        cnv.drawString(100, 132, str(prof.get("upi") or ""))

        if is_tax and prof.get("hsn"):
            cnv.drawString(277, 196, "HSN/SAC :")
            cnv.drawString(372 - stringWidth(str(prof["hsn"]), REPORTLAB_FONT, 9), 196, str(prof["hsn"]))

    # Summary Totals (Right Side)
    cnv.setFont(REPORTLAB_FONT, 11)
    if not is_content_only:
        cnv.drawString(420, 197, "Sub Total")
    subtotal = float(inv.get("subtotal") or 0.0)
    sub_str = f"{subtotal:.2f}"
    cnv.drawString(547 - stringWidth(sub_str, REPORTLAB_FONT, 11), 197, sub_str)

    cnv.setFont(REPORTLAB_FONT, 9)
    if not is_content_only:
        cnv.drawString(420, 182, "Adjustments")
    adj = float(inv.get("adjustment") or 0.0)
    adj_str = f"{adj:.2f}"
    cnv.drawString(547 - stringWidth(adj_str, REPORTLAB_FONT, 9), 182, adj_str)

    if is_tax:
        cgst_rate = float(inv.get("cgst_rate") if inv.get("cgst_rate") is not None else 0.0)
        sgst_rate = float(inv.get("sgst_rate") if inv.get("sgst_rate") is not None else 0.0)
        cgst_amt = float(inv.get("cgst_amount") or 0.0)
        sgst_amt = float(inv.get("sgst_amount") or 0.0)
        if not is_content_only:
            cnv.drawString(420, 168, "SGST")
        cnv.drawString(451, 168, f"{sgst_rate:g}%")
        cnv.drawString(547 - stringWidth(f"{sgst_amt:.2f}", REPORTLAB_FONT, 9), 168, f"{sgst_amt:.2f}")

        if not is_content_only:
            cnv.drawString(420, 155, "CGST")
        cnv.drawString(451, 155, f"{cgst_rate:g}%")
        cnv.drawString(547 - stringWidth(f"{cgst_amt:.2f}", REPORTLAB_FONT, 9), 155, f"{cgst_amt:.2f}")

    if not is_content_only:
        cnv.drawString(420, 142, "Round Off")
    round_off = float(inv.get("round_off") or 0.0)
    round_str = f"{round_off:.2f}"
    cnv.drawString(547 - stringWidth(round_str, REPORTLAB_FONT, 9), 142, round_str)

    cnv.setFont(REPORTLAB_FONT, 12)
    if not is_content_only:
        cnv.drawString(394, 125, "Grand Total")
    grand_total = float(inv.get("grand_total") or 0.0)
    gt_str = f"{grand_total:.2f}"
    cnv.drawString(547 - stringWidth(gt_str, REPORTLAB_FONT, 12), 125, gt_str)

    # Bottom Notes & Signatures
    cnv.setFont(REPORTLAB_FONT, 9)
    if not is_content_only:
        cnv.setFillColor(r_colors.gray)
        cnv.drawString(52, 110, "Notes")
    notes = str(inv.get("notes") or "")
    if notes:
        cnv.setFillColor(r_colors.black if is_content_only else r_colors.gray)
        cnv.drawString(60, 94, notes)

    cnv.setFillColor(r_colors.black)
    cnv.setFont(REPORTLAB_FONT, 9.5)
    words = str(inv.get("amount_in_words") or "")
    cnv.drawString(56, 56, words)

    if not is_content_only:
        cnv.setFont(REPORTLAB_FONT, 8)
        cnv.drawString(462, 52, "Authorized Signature")

        cnv.setFont(REPORTLAB_FONT, 10.5)
        sign_x = 595 - 49 - stringWidth(company_name, REPORTLAB_FONT, 10.5)
        cnv.drawString(sign_x, 107, company_name)
        cnv.drawString(sign_x - 20, 107, "For")

        # Hardcoded Gray Footer
        cnv.setFont(REPORTLAB_FONT, 7.5)
        cnv.setFillColor(r_colors.HexColor("#64748B"))
        footer_text = "Invoice Software Developed by Garvi Infotech, Ph: 9791266686"
        cnv.drawString(552 - stringWidth(footer_text, REPORTLAB_FONT, 7.5), 35, footer_text)

    cnv.save()
    return str(target_path)


# ==========================================
# 2. DELIVERY CHALLAN GENERATOR (A5)
# ==========================================
def generate_delivery_pdf(dc_id: int, out_path: str = None) -> str:
    conn = get_db_connection()
    c = conn.cursor()

    c.execute("SELECT * FROM delivery_challans WHERE id = ? OR dc_no = ?", (dc_id, str(dc_id)))
    dc_row = c.fetchone()
    if not dc_row:
        conn.close()
        raise ValueError(f"Delivery Challan #{dc_id} not found.")
    dc = dict(dc_row)

    c.execute("""
        SELECT * FROM delivery_items
        WHERE dc_id = ?
        ORDER BY item_order ASC, id ASC
    """, (dc["id"],))
    items = [dict(r) for r in c.fetchall()]

    c.execute("SELECT * FROM clients WHERE client_name = ?", (dc.get("client_name"),))
    client_row = c.fetchone()
    client = dict(client_row) if client_row else {}

    dc_type = str(dc.get("dc_type") or "REGULAR").upper()
    profile_type = "Tax Invoice" if "TAX" in dc_type else "Regular Invoice"

    c.execute("""
        SELECT logo, company, add1, add2, city, phone_no, email FROM profile WHERE profile = ?
    """, (profile_type,))
    prof_row = c.fetchone()
    conn.close()

    prof = dict(prof_row) if prof_row else {
        "company": "GARVI SCREEN PRINTING",
        "add1": "",
        "add2": "",
        "city": "Tirupur",
        "phone_no": "",
        "email": ""
    }

    settings = get_settings()
    dc_no = str(dc.get("dc_no", "50000")).strip()
    c_short = (dc.get("client_name") or "client").split()[0]
    safe_name = "".join(ch for ch in f"{dc_no}_{c_short}" if ch.isalnum() or ch in ('_', '-'))

    if out_path:
        target_path = Path(out_path)
    else:
        out_dir = Path(settings["invoice_pdf"]) / "delieveries"
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            out_dir = ROOT_DIR / "delieveries"
            out_dir.mkdir(parents=True, exist_ok=True)
        target_path = out_dir / f"DC_{safe_name}.pdf"

    cnv = canvas.Canvas(str(target_path), pagesize=A5)
    cnv.setTitle(f"Delivery Challan #{dc_no}")

    # Outer Border & Dividers
    cnv.setLineWidth(1)
    cnv.rect(35, 30, 348, 537)
    cnv.rect(35, 390, 348, 17, fill=1) # Table header bar
    cnv.line(35, 472, 383, 472)
    cnv.line(35, 110, 383, 110)
    cnv.line(35, 90, 383, 90)
    cnv.line(141, 483, 141, 538)
    cnv.line(272, 483, 272, 538)

    # Table vertical dividers
    cnv.line(208, 110, 208, 390)
    cnv.line(244, 110, 244, 390)
    cnv.line(294, 90, 294, 390)
    cnv.line(359, 90, 359, 390)

    # Logo
    logo_path = prof.get("logo") or ""
    draw_logo_in_box(cnv, logo_path, 62, 496, 45, 45, center_in_box=True)

    company_name = prof.get("company") or "GARVI SCREEN PRINTING"
    cnv.setFont(REPORTLAB_FONT, 10)
    cnv.drawString(88 - (stringWidth(company_name, REPORTLAB_FONT, 10) / 2), 481, company_name)

    # Company Details
    cnv.setFont(REPORTLAB_FONT, 8)
    cnv.drawString(149, 529, str(prof.get("add1") or ""))
    cnv.drawString(149, 515, f"{prof.get('add2') or ''}, {prof.get('city') or ''}".strip(", "))
    cnv.drawString(149, 500, str(prof.get("phone_no") or ""))
    cnv.drawString(149, 487, str(prof.get("email") or ""))

    # Header Top Right
    cnv.setFont(REPORTLAB_FONT, 13)
    challan_title = "Delivery Challan"
    cnv.drawString(376 - stringWidth(challan_title, REPORTLAB_FONT, 13), 552, challan_title)

    cnv.setFont(REPORTLAB_FONT, 8)
    cnv.drawString(280, 522, "No :")
    cnv.setFont(REPORTLAB_FONT, 11)
    cnv.drawString(376 - stringWidth(dc_no, REPORTLAB_FONT, 11), 522, dc_no)

    cnv.setFont(REPORTLAB_FONT, 8)
    cnv.drawString(280, 492, "Date : ")
    date_display = format_dd_mm_yyyy(dc.get("date"))
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(376 - stringWidth(date_display, REPORTLAB_FONT, 9), 492, date_display)

    # Client Info
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(41, 460, "To :")
    client_name = dc.get("client_name") or ""
    cnv.setFont(REPORTLAB_FONT, 13)
    cnv.drawString(63, 446, client_name)

    c_city = client.get("city") or ""
    c_state = client.get("state") or ""
    client_city_state = f"{c_city}, {c_state}" if (c_city and c_state) else (c_city or c_state)
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(63, 424, client_city_state)

    # Table Header (White on Black)
    cnv.setFillColor(r_colors.white)
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(42, 395, "File Name")
    cnv.drawString(212, 395, "Details")
    cnv.drawString(255, 395, "Format")
    cnv.drawString(314, 395, "Size")
    cnv.drawString(364, 395, "Col")

    # Table Items
    table_rows = []
    total_colors = 0
    for it in items:
        fn = str(it.get("file_name") or "")
        det = str(it.get("details") or "")
        fmt = str(it.get("format_name") or "")
        w_raw = it.get("size_w")
        h_raw = it.get("size_h")
        w_str = f"{float(w_raw):g}" if (w_raw not in (None, "")) else ""
        h_str = f"{float(h_raw):g}" if (h_raw not in (None, "")) else ""
        x_val = "X" if (w_str or h_str) else ""
        col = int(it.get("color") or 0)
        total_colors += col
        col_str = str(col) if col else ""
        table_rows.append([fn, det, fmt, w_str, x_val, h_str, col_str])

    if not table_rows:
        table_rows.append(["", "", "", "", "", "", ""])

    col_widths = [173, 36, 50, 23, 17, 23, 24]
    tbl = Table(table_rows, colWidths=col_widths)
    tbl.setStyle(TableStyle([
        ('ALIGN', (0, 0), (0, -1), 'LEFT'),
        ('ALIGN', (1, 0), (-2, -1), 'CENTER'),
        ('ALIGN', (-1, 0), (-1, -1), 'RIGHT'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
        ('FONTSIZE', (0, 0), (-1, -1), 9.5),
        ('FONTNAME', (0, 0), (-1, -1), REPORTLAB_FONT)
    ]))
    tbl.wrapOn(cnv, 0, 0)
    tbl.drawOn(cnv, 34, 390 - tbl._height)

    # Bottom
    cnv.setFillColor(r_colors.black)
    cnv.setFont(REPORTLAB_FONT, 9.5)
    cnv.drawString(308, 94, "Total")
    total_col_val = str(dc.get("total_colors") or total_colors)
    cnv.drawString(379 - stringWidth(total_col_val, REPORTLAB_FONT, 9.5), 95, total_col_val)

    cnv.drawString(44, 77, "Receiver's Signature")
    notes = str(dc.get("notes") or "").strip()
    cnv.drawString(44, 38, notes)

    cnv.setFont(REPORTLAB_FONT, 10.5)
    sign_w = stringWidth(company_name, REPORTLAB_FONT, 10.5)
    sign_x = 419 - 44 - sign_w
    cnv.drawString(sign_x, 74, company_name)
    cnv.drawString(sign_x - 20, 74, "For")

    # Hardcoded Gray Footer
    cnv.setFont(REPORTLAB_FONT, 7.5)
    cnv.setFillColor(r_colors.HexColor("#64748B"))
    footer_text = "Invoice Software Developed by Garvi Infotech, Ph: 9791266686"
    cnv.drawString(383 - stringWidth(footer_text, REPORTLAB_FONT, 7.5), 19, footer_text)

    cnv.save()
    return str(target_path)


# ==========================================
# 3. STATEMENT GENERATOR (A4)
# ==========================================
def generate_statement_pdf(client_name: str, from_date: str = None, to_date: str = None, out_path: str = None) -> str:
    conn = get_db_connection()
    c = conn.cursor()

    c.execute("SELECT * FROM clients WHERE client_name = ?", (client_name,))
    client_row = c.fetchone()
    client = dict(client_row) if client_row else {}

    gstn = (client.get("gstn") or "").strip()
    is_tax = gstn and gstn.lower() not in ("non gst", "nongst", "none", "-")
    profile_type = "Tax Invoice" if is_tax else "Regular Invoice"

    c.execute("SELECT company, logo FROM profile WHERE profile = ?", (profile_type,))
    prof_row = c.fetchone()

    company_name = prof_row["company"] if (prof_row and prof_row["company"]) else "VENPA DESIGNERS"
    logo_path = prof_row["logo"] if (prof_row and prof_row["logo"]) else ""

    # Fetch statements rows
    sql = "SELECT date, ref, particulars, billed, received FROM statements WHERE client_name = ?"
    params = [client_name]
    if from_date and to_date:
        sql += " AND date BETWEEN ? AND ?"
        params.extend([from_date, to_date])
    sql += " ORDER BY date ASC"

    c.execute(sql, params)
    statements = [dict(r) for r in c.fetchall()]

    # Calculate Opening Balance before from_date
    opening_balance = 0.0
    if from_date:
        c.execute("""
            SELECT SUM(COALESCE(billed, 0)) - SUM(COALESCE(received, 0))
            FROM statements
            WHERE client_name = ? AND date < ?
        """, (client_name, from_date))
        ob_row = c.fetchone()
        if ob_row and ob_row[0] is not None:
            opening_balance = float(ob_row[0])
    conn.close()

    total_billed = sum(float(r.get("billed") or 0.0) for r in statements)
    total_received = sum(float(r.get("received") or 0.0) for r in statements)
    total_balance = opening_balance + total_billed - total_received

    settings = get_settings()
    safe_cname = "".join(ch for ch in client_name if ch.isalnum() or ch in ('_', '-'))
    date_range_label = f"{format_dd_mm_yyyy(from_date)} to {format_dd_mm_yyyy(to_date)}" if (from_date and to_date) else "All Time"

    if out_path:
        target_path = Path(out_path)
    else:
        out_dir = Path(settings["invoice_pdf"]) / "statements"
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            out_dir = ROOT_DIR / "statements"
            out_dir.mkdir(parents=True, exist_ok=True)
        stamp = date_range_label.replace(" ", "_").replace("to", "-")
        target_path = out_dir / f"Statement_{safe_cname}_{stamp}.pdf"

    cnv = canvas.Canvas(str(target_path), pagesize=A4)
    cnv.setTitle(f"Statement - {client_name}")

    footer_text = "Invoice Software Developed by Garvi Infotech, Ph: 9791266686"

    # Multi-page calculation
    total_pages = 1
    sim_y = 662
    for _ in statements:
        if sim_y < 50:
            total_pages += 1
            sim_y = 755
        sim_y -= 20
    if sim_y - 80 < 30:
        total_pages += 1

    def draw_page_header(page_num):
        box_top_y = 790
        cnv.setFillColor(r_colors.black)
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawRightString(540, box_top_y + 10, f"Page {page_num} of {total_pages}")

        if page_num == 1:
            cnv.setFont(REPORTLAB_FONT, 14)
            cnv.drawString(452, 765, "Statement")
            cnv.setFont(REPORTLAB_FONT, 12)
            cnv.drawString(278, 754, "Period")
            cnv.setFont(REPORTLAB_FONT, 11)
            cnv.drawString(218, 734, date_range_label)

            cnv.setFont(REPORTLAB_FONT, 9.5)
            cnv.drawString(67, 713, "To:")
            cnv.setFont(REPORTLAB_FONT, 14)
            cnv.drawString(92, 704, client_name)

            cnv.setFont(REPORTLAB_FONT, 9.5)
            comp_w = stringWidth(company_name, REPORTLAB_FONT, 9.5)
            cnv.drawString(61, 731, company_name)

            if logo_path and os.path.exists(logo_path):
                logo_h = 39
                cnv_x = 61 + (comp_w / 2) - (logo_h / 2)
                draw_logo_in_box(cnv, logo_path, cnv_x, 747, logo_h, logo_h, center_in_box=True)

            cnv.setFillColor(r_colors.black)
            cnv.rect(55, 678, 485, 19, fill=1)
            cnv.setFillColor(r_colors.white)
            cnv.setFont(REPORTLAB_FONT, 9.5)
            cnv.drawString(60, 684, "S.No")
            cnv.drawString(118, 684, "Date")
            cnv.drawString(180, 684, "Ref")
            cnv.drawString(217, 684, "Particulars")
            cnv.drawString(421, 684, "Billed")
            cnv.drawString(484, 684, "Received")

            cnv.setFillColor(r_colors.black)
            cnv.line(55, 727, 540, 727)
            return 662, box_top_y, 678
        else:
            col_header_y = box_top_y - 19
            cnv.setFillColor(r_colors.black)
            cnv.rect(55, col_header_y, 485, 19, fill=1)
            cnv.setFillColor(r_colors.white)
            cnv.setFont(REPORTLAB_FONT, 9.5)
            cnv.drawString(60, col_header_y + 6, "S.No")
            cnv.drawString(118, col_header_y + 6, "Date")
            cnv.drawString(180, col_header_y + 6, "Ref")
            cnv.drawString(217, col_header_y + 6, "Particulars")
            cnv.drawString(421, col_header_y + 6, "Billed")
            cnv.drawString(484, col_header_y + 6, "Received")
            cnv.setFillColor(r_colors.black)
            return col_header_y - 16, box_top_y, col_header_y

    start_x = 55
    row_height = 20
    column_widths = [38, 72, 51, 189, 63, 71]

    page_num = 1
    current_y, box_top_y, table_top_y = draw_page_header(page_num)
    serial_no = 1

    for row in statements:
        if current_y < 50:
            cnv.setLineWidth(1)
            cnv.rect(55, 50, 485, box_top_y - 50)
            for x_pos in [94, 166, 211, 398, 470]:
                cnv.line(x_pos, table_top_y, x_pos, 50)
            cnv.setFillColor(r_colors.HexColor("#64748B"))
            cnv.setFont(REPORTLAB_FONT, 7.5)
            cnv.drawRightString(540, 40, footer_text)
            cnv.setFillColor(r_colors.black)
            cnv.showPage()
            page_num += 1
            current_y, box_top_y, table_top_y = draw_page_header(page_num)

        cnv.setFont(REPORTLAB_FONT, 9)
        cursor_x = start_x
        s_no_str = str(serial_no)
        cnv.drawString(cursor_x + column_widths[0] / 2 - stringWidth(s_no_str, REPORTLAB_FONT, 9) / 2, current_y, s_no_str)
        cursor_x += column_widths[0]

        d_str = format_dd_mm_yyyy(row.get("date"))
        cnv.drawString(cursor_x + 11, current_y, d_str)
        cursor_x += column_widths[1]

        cnv.drawString(cursor_x + 11, current_y, str(row.get("ref") or ""))
        cursor_x += column_widths[2]

        cnv.drawString(cursor_x, current_y, str(row.get("particulars") or ""))
        cursor_x += column_widths[3]

        b_val = float(row.get("billed") or 0.0)
        b_str = f"{b_val:.2f}" if b_val > 0 else ""
        cnv.drawRightString(cursor_x + column_widths[4] - 5, current_y, b_str)
        cursor_x += column_widths[4]

        r_val = float(row.get("received") or 0.0)
        r_str = f"{r_val:.2f}" if r_val > 0 else ""
        cnv.drawRightString(cursor_x + column_widths[5] - 5, current_y, r_str)

        current_y -= row_height
        serial_no += 1

    if current_y - 80 < 30:
        cnv.setLineWidth(1)
        cnv.rect(55, 50, 485, box_top_y - 50)
        for x_pos in [94, 166, 211, 398, 470]:
            cnv.line(x_pos, table_top_y, x_pos, 50)
        cnv.setFillColor(r_colors.HexColor("#64748B"))
        cnv.setFont(REPORTLAB_FONT, 7.5)
        cnv.drawRightString(540, 40, footer_text)
        cnv.setFillColor(r_colors.black)
        cnv.showPage()
        page_num += 1
        current_y, box_top_y, table_top_y = draw_page_header(page_num)

    statement_end_y = current_y - 1
    cnv.setLineWidth(1)
    cnv.line(55, statement_end_y, 540, statement_end_y)

    bottom_text_y = statement_end_y - 13
    cnv.setFont(REPORTLAB_FONT, 9.5)
    cnv.drawRightString(392, bottom_text_y, "Old Balance")

    op_dr = f"{opening_balance:.2f}" if opening_balance > 0 else ""
    op_cr = f"{abs(opening_balance):.2f}" if opening_balance < 0 else ""
    if op_dr:
        cnv.drawRightString(465, bottom_text_y, op_dr)
    if op_cr:
        cnv.drawRightString(535, bottom_text_y, op_cr)

    transactions_y = statement_end_y - 27
    cnv.drawRightString(392, transactions_y, "Transactions")
    tr_dr = f"{total_billed:.2f}"
    tr_cr = f"{total_received:.2f}"
    cnv.drawRightString(465, transactions_y, tr_dr)
    cnv.drawRightString(535, transactions_y, tr_cr)

    transactions_end_y = transactions_y - 5
    cnv.setLineWidth(1)
    cnv.line(55, transactions_end_y, 540, transactions_end_y)

    total_balance_y = transactions_end_y - 16
    cnv.setFont(REPORTLAB_FONT, 14)
    cnv.drawRightString(392, total_balance_y, "Total Balance")
    cl_dr = f"{total_balance:.2f}" if total_balance > 0 else ""
    cl_cr = f"{abs(total_balance):.2f}" if total_balance < 0 else ""
    if cl_dr:
        cnv.drawRightString(465, total_balance_y, cl_dr)
    if cl_cr:
        cnv.drawRightString(535, total_balance_y, cl_cr)

    bottom_y = total_balance_y - 8
    cnv.rect(55, bottom_y, 485, box_top_y - bottom_y)

    for x_pos in [94, 166, 211]:
        cnv.line(x_pos, table_top_y, x_pos, statement_end_y)
    for x_pos in [398, 470]:
        cnv.line(x_pos, table_top_y, x_pos, bottom_y)

    cnv.setFont(REPORTLAB_FONT, 8)
    cnv.setFillColor(r_colors.HexColor("#64748B"))
    statement_footer = "Invoice Software Developed by Garvi Infotech, Ph: 97912 66686"
    cnv.drawCentredString((55 + 540) / 2, bottom_y - 12, statement_footer)

    cnv.save()
    return str(target_path)


# ==========================================
# 5. QUOTATION GENERATOR (A4) - Matching V30 & Attachment Spec
# ==========================================
def generate_quotation_pdf(client_name: str, gst_text: str = "0%", out_path: str = None) -> str:
    conn = get_db_connection()
    c_cur = conn.cursor()

    c_cur.execute("SELECT * FROM clients WHERE client_name = ?", (client_name,))
    client_row = c_cur.fetchone()
    client = dict(client_row) if client_row else {}

    is_gst = bool(client.get("is_gst"))
    gstn_val = str(client.get("gstn") or "").strip().lower()
    if gstn_val and gstn_val not in ("non gst", "nongst", "none", "null", "-", ""):
        is_gst = True

    profile_type = "Tax Invoice" if is_gst else "Regular Invoice"
    c_cur.execute("SELECT company, add1, add2, city, phone_no, email, logo FROM profile WHERE profile = ? LIMIT 1", (profile_type,))
    prof_row = c_cur.fetchone()
    company_name = prof_row["company"] if (prof_row and prof_row["company"]) else "GARVI SCREEN PRINTING"
    address1 = prof_row["add1"] if (prof_row and prof_row["add1"]) else ""
    address2 = f"{prof_row['add2'] or ''}, {prof_row['city'] or ''}".strip(", ") if prof_row else "Tirupur"
    phone_no = str(prof_row["phone_no"] or "") if prof_row else ""
    email = prof_row["email"] if (prof_row and prof_row["email"]) else ""
    logo_path = prof_row["logo"] if (prof_row and prof_row["logo"]) else ""

    # Fetch quotation items (product_formats + group_prices)
    pg_id = client.get("price_group_id") or 1
    c_cur.execute("""
        SELECT pf.name, COALESCE(pf.details, ''),
               COALESCE(gp.rate, pf.default_rate, 0.0) as amount
        FROM product_formats pf
        LEFT JOIN group_prices gp ON gp.format_id = pf.id AND gp.price_group_id = ?
        ORDER BY pf.sort_order, pf.id
    """, (pg_id,))
    quotation_items = c_cur.fetchall()

    if not out_path:
        out_dir = Path("D:/My Invoices/pdf/quotations")
        if not out_dir.exists():
            out_dir = ROOT_DIR / "pdf" / "quotations"
        out_dir.mkdir(parents=True, exist_ok=True)
        clean_name = "".join(c for c in client_name if c.isalnum() or c in (" ", "_", "-")).strip()
        out_path = str(out_dir / f"{clean_name}_quotation.pdf")

    cnv = canvas.Canvas(out_path, pagesize=A4)
    cnv.setTitle(f"{client_name} - Quotation")
    cnv.setAuthor("Garvi Screen Printing")
    cnv.setSubject("Quotation")

    today_str = datetime.now().strftime("%d-%m-%Y")

    # Outer border (matching attachment)
    cnv.setLineWidth(1)
    cnv.setStrokeColor(r_colors.black)
    cnv.rect(54, 50, 487, 755)

    # 1. Company Logo & Info Header Block
    comp_x = 68
    if draw_logo_in_box(cnv, logo_path, 66, 742, 40, 40, center_in_box=False):
        comp_x = 114

    cnv.setFont(REPORTLAB_FONT, 11)
    cnv.drawString(comp_x, 762, company_name)

    c_w = stringWidth(company_name, REPORTLAB_FONT, 11)
    vl_x = comp_x + c_w + 10
    cnv.setLineWidth(0.75)
    cnv.line(vl_x, 740, vl_x, 786)

    cnv.setFont(REPORTLAB_FONT, 8.5)
    cnv.drawString(vl_x + 10, 778, address1)
    cnv.drawString(vl_x + 10, 766, address2)
    cnv.drawString(vl_x + 10, 754, phone_no)
    cnv.drawString(vl_x + 10, 742, email)

    cnv.setFont(REPORTLAB_FONT, 15)
    cnv.drawRightString(526, 774, "QUOTATION")
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawRightString(526, 752, f"Date: {today_str}")

    # Divider line after header
    cnv.setLineWidth(0.75)
    cnv.line(54, 736, 541, 736)

    # 2. Client Name & Address Block
    cnv.setFont(REPORTLAB_FONT, 9.5)
    cnv.drawString(68, 718, "To :")
    cnv.setFont(REPORTLAB_FONT, 13)
    cnv.drawString(68, 700, client_name)

    addr_lines = format_client_address_lines(client)
    r_y = 718
    for line in addr_lines[:4]:
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawRightString(526, r_y, line)
        r_y -= 13

    # Divider line above table
    cnv.line(54, 665, 541, 665)

    # 3. Table Header (Black background with white text, matching attachment)
    cnv.setFillColor(r_colors.black)
    cnv.rect(54, 638, 487, 27, fill=1, stroke=0)
    cnv.setFillColor(r_colors.white)
    cnv.setFont(REPORTLAB_FONT, 10)
    cnv.drawCentredString(79, 648, "S.No")
    cnv.drawString(114, 648, "Format")
    cnv.drawString(234, 648, "Details")
    cnv.drawRightString(526, 648, "Amount")
    cnv.setFillColor(r_colors.black)

    # 4. Table Items
    cur_y = 638
    row_height = 20
    cnv.setFont(REPORTLAB_FONT, 9)
    for idx, item in enumerate(quotation_items):
        cur_y -= row_height
        sno = str(idx + 1)
        fmt = item["name"] if isinstance(item, dict) else item[0]
        dtls = (item["description"] if isinstance(item, dict) else item[1]) or ""
        rate_val = item["amount"] if isinstance(item, dict) else item[2]
        rate_str = f"{float(rate_val or 0.0):.2f}"

        cnv.drawCentredString(79, cur_y + 5, sno)
        cnv.drawString(114, cur_y + 5, fmt)
        cnv.drawString(234, cur_y + 5, dtls)
        cnv.drawRightString(526, cur_y + 5, rate_str)

        if cur_y < 230:
            break

    cnv.line(54, cur_y, 541, cur_y)

    # Vertical dividing lines
    cnv.setLineWidth(0.6)
    for vx in (104, 224, 450):
        cnv.line(vx, 638, vx, cur_y)

    # 5. GST Row
    tax_y = cur_y - 20
    gst_pct = gst_text if "%" in gst_text else f"{gst_text}%"

    cnv.setFont(REPORTLAB_FONT, 10)
    cnv.drawString(234, tax_y + 4, "Goods and Services Tax")
    cnv.drawRightString(526, tax_y + 4, gst_pct)
    cnv.line(54, tax_y - 4, 541, tax_y - 4)

    # 6. Notes
    notes_y = tax_y - 24
    cnv.setFont(REPORTLAB_FONT, 10)
    cnv.drawString(68, notes_y + 4, "Note:")
    cnv.setFont(REPORTLAB_FONT, 8.5)
    cnv.drawString(88, notes_y - 10, "1. Design charges will be applied for complex artwork work.")
    cnv.drawString(88, notes_y - 22, "2. All prices apply to new prints, reprints, or reworks, based on film size.")
    cnv.line(54, notes_y - 34, 541, notes_y - 34)

    # 7. Signature Block
    sig_y = notes_y - 56
    cnv.setFont(REPORTLAB_FONT, 10)
    cnv.drawRightString(526, sig_y, f"For {company_name}")
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawRightString(526, sig_y - 40, "Authorized Signatory")

    # Footer software attribution
    cnv.setFont(REPORTLAB_FONT, 7.5)
    cnv.setFillColor(r_colors.HexColor("#64748B"))
    cnv.drawRightString(540, 38, "Invoice Software Developed by Garvi Infotech, Ph: 97912 66686")

    cnv.save()
    return str(out_path)


# ==========================================
# 4. 12-UP DESIGN ARTWORK PROOF SHEET (A4)
# ==========================================
def _resolve_artwork_item_names(items: list) -> list:
    """Resolve effective FN display names by inheriting previous item's file_name + details when file_name is empty."""
    last_fn = ""
    for it in (items or []):
        if not isinstance(it, dict):
            continue
        raw_fn = str(it.get("file_name") or "").strip()
        det = str(it.get("details") or "").strip()
        if raw_fn:
            last_fn = raw_fn
            eff = raw_fn
        else:
            eff = " ".join(part for part in (last_fn, det) if part)
        it["_effective_file_name"] = eff
    return items


def generate_design_artwork_from_items_pdf(raw_items: list, out_path: str = None) -> str:
    _resolve_artwork_item_names(raw_items)
    # Rule 1: Unattached columns must skip
    valid_items = []
    for it in raw_items:
        p = (it.get("design_image_path") or "").strip()
        if p and os.path.exists(p):
            valid_items.append(it)

    # Rule 2: If a client's images finish in a row, next client starts from next row
    # Group by client_name preserving order
    clients_map = {}
    for it in valid_items:
        c_name = str(it.get("client_name") or "General").strip()
        if c_name not in clients_map:
            clients_map[c_name] = []
        clients_map[c_name].append(it)

    grid_items = []
    for c_name, c_list in clients_map.items():
        grid_items.extend(c_list)
        pad = (3 - (len(c_list) % 3)) % 3
        for _ in range(pad):
            grid_items.append(None)

    settings = get_settings()
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    if out_path:
        target_path = Path(out_path)
    else:
        out_dir = Path(settings["invoice_pdf"]) / "designs"
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            out_dir = ROOT_DIR / "designs"
            out_dir.mkdir(parents=True, exist_ok=True)
        target_path = out_dir / f"Proof_12Up_{stamp}.pdf"

    cnv = canvas.Canvas(str(target_path), pagesize=A4)
    page_w, page_h = A4

    cols = 3
    rows = 4
    items_per_page = cols * rows
    margin_x = 8 * mm
    margin_y = 8 * mm
    usable_w = page_w - (2 * margin_x)
    usable_h = page_h - (2 * margin_y)

    cell_w = usable_w / cols
    cell_h = usable_h / rows

    total_pages = max(1, (len(grid_items) + items_per_page - 1) // items_per_page)

    for page_idx in range(total_pages):
        start_idx = page_idx * items_per_page
        page_items = grid_items[start_idx : start_idx + items_per_page]

        for i in range(items_per_page):
            col_i = i % cols
            row_i = i // cols
            x = margin_x + (col_i * cell_w)
            y = (page_h - margin_y) - ((row_i + 1) * cell_h)

            it = page_items[i] if i < len(page_items) else None
            if it:
                fname = str(it.get("_effective_file_name") or it.get("file_name") or "Artwork").strip() or "Artwork"
                col_cnt = str(it.get("total_color") or it.get("color") or "-")
                img_path = it.get("design_image_path")

                cnv.setStrokeColor(r_colors.HexColor("#CBD5E1"))
                cnv.setLineWidth(0.5)
                cnv.rect(x + 2, y + 2, cell_w - 4, cell_h - 4, fill=0)

                # Image Box
                img_w = cell_w - 12
                img_h = cell_h - 38
                img_x = x + 6
                img_y = y + 32

                if img_path and os.path.exists(img_path):
                    try:
                        img = PILImage.open(img_path)
                        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                            bg = PILImage.new("RGB", img.size, (255, 255, 255))
                            bg.paste(img, mask=img.split()[-1])
                            img = bg
                        else:
                            img = img.convert("RGB")
                        cnv.drawImage(
                            ImageReader(img),
                            img_x, img_y,
                            width=img_w, height=img_h,
                            preserveAspectRatio=True,
                            anchor='c'
                        )
                    except Exception:
                        pass

                # Under Image: File Name & Color only (Left-aligned: FN: {fname}, Color : {col})
                cnv.setFont(REPORTLAB_FONT, 8.5)
                cnv.setFillColor(r_colors.HexColor("#0F172A"))
                fn_str = f"FN: {fname}"
                cnv.drawString(x + 6, y + 18, fn_str[:28])

                cnv.setFont(REPORTLAB_FONT, 8)
                cnv.setFillColor(r_colors.HexColor("#475569"))
                cleaned_col = str(col_cnt).strip()
                if cleaned_col.lower().startswith("color"):
                    cleaned_col = cleaned_col[5:].lstrip(" :")
                elif cleaned_col.lower().startswith("col"):
                    cleaned_col = cleaned_col[3:].lstrip(" :")
                col_label = f"Color : {cleaned_col}"
                cnv.drawString(x + 6, y + 6, col_label)

        cnv.showPage()

    cnv.save()
    return str(target_path)


def generate_design_artwork_pdf(source_type: str, source_id: int, out_path: str = None) -> str:
    # If source_type is actually a path to a JSON file of items
    if os.path.exists(source_type) and source_type.endswith(".json"):
        with open(source_type, "r", encoding="utf-8") as f:
            items = json.load(f)
        return generate_design_artwork_from_items_pdf(items, out_path)

    conn = get_db_connection()
    c = conn.cursor()

    is_del = source_type.lower() == "delivery"
    if is_del:
        c.execute("SELECT dc_no as ref_no, client_name, date FROM delivery_challans WHERE id = ?", (source_id,))
        parent = c.fetchone()
        c.execute("""
            SELECT file_name, details, format_name, size_w, size_h, color, total_color, design_image_path
            FROM delivery_items WHERE dc_id = ? ORDER BY item_order ASC, id ASC
        """, (source_id,))
    else:
        c.execute("SELECT invoice_no as ref_no, client_name, date FROM invoices WHERE id = ?", (source_id,))
        parent = c.fetchone()
        c.execute("""
            SELECT file_name, details, format_name, size_w, size_h, color, total_color, design_image_path
            FROM invoice_items WHERE invoice_id = ? ORDER BY item_order ASC, id ASC
        """, (source_id,))

    items = [dict(r) for r in c.fetchall()]
    conn.close()

    c_name = parent["client_name"] if parent else "General"
    for it in items:
        it["client_name"] = c_name
    _resolve_artwork_item_names(items)

    return generate_design_artwork_from_items_pdf(items, out_path)


def pdf_to_preview_base64_pages(pdf_path: str, dpi: int = 150) -> list:
    """Renders all pages of a PDF to base64-encoded PNG data URLs using PyMuPDF (fitz)."""
    import fitz
    import base64
    pages = []
    doc = fitz.open(pdf_path)
    for page in doc:
        pix = page.get_pixmap(dpi=dpi)
        b64 = base64.b64encode(pix.tobytes("png")).decode("utf-8")
        pages.append(f"data:image/png;base64,{b64}")
    doc.close()
    return pages


# ==========================================
# CLI ENTRYPOINT FOR TAURI
# ==========================================
def generate_for_preview(gen_fn, *args, prefix="dvoice_prev", **kwargs):
    import tempfile
    settings = get_settings()
    save_to_dir = settings.get("pdf_generation", "No").lower() == "yes"
    if save_to_dir:
        out = gen_fn(*args, **kwargs)
        pages = pdf_to_preview_base64_pages(out, dpi=150)
        return out, pages
    fd, tmp_path = tempfile.mkstemp(prefix=f"{prefix}_", suffix=".pdf")
    os.close(fd)
    try:
        out = gen_fn(*args, out_path=tmp_path, **kwargs)
        pages = pdf_to_preview_base64_pages(out, dpi=150)
    finally:
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except OSError:
            pass
    return "", pages


def generate_bulk_for_preview(gen_fn, ids: list, prefix="bulk_prev"):
    import fitz
    import tempfile
    settings = get_settings()
    save_to_dir = settings.get("pdf_generation", "No").lower() == "yes"
    all_pages = []
    merged_doc = fitz.open()
    for doc_id in ids:
        if save_to_dir:
            p = gen_fn(doc_id)
            all_pages.extend(pdf_to_preview_base64_pages(p, dpi=150))
            src_doc = fitz.open(p)
            merged_doc.insert_pdf(src_doc)
            src_doc.close()
        else:
            fd, tmp_p = tempfile.mkstemp(prefix=f"{prefix}_{doc_id}_", suffix=".pdf")
            os.close(fd)
            try:
                p = gen_fn(doc_id, out_path=tmp_p)
                all_pages.extend(pdf_to_preview_base64_pages(p, dpi=150))
                src_doc = fitz.open(p)
                merged_doc.insert_pdf(src_doc)
                src_doc.close()
            finally:
                try:
                    if os.path.exists(tmp_p):
                        os.remove(tmp_p)
                except OSError:
                    pass
    if save_to_dir:
        tmp_out = os.path.join(tempfile.gettempdir(), f"{prefix}_{os.getpid()}.pdf")
        merged_doc.save(tmp_out)
        merged_doc.close()
        return tmp_out, all_pages
    merged_doc.close()
    return "", all_pages


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Usage: python pdf_generator.py <command> <id/arg> [extra_args...]"}))
        sys.exit(1)

    cmd = sys.argv[1].lower()
    arg1 = sys.argv[2]

    try:
        if cmd == "invoice":
            tpl_arg = sys.argv[3] if len(sys.argv) > 3 else None
            out = generate_invoice_pdf(int(arg1), template_override=tpl_arg)
            print(json.dumps({"success": True, "path": out, "type": "invoice"}))
        elif cmd == "preview_invoice":
            tpl_arg = sys.argv[3] if len(sys.argv) > 3 else None
            out, pages = generate_for_preview(generate_invoice_pdf, int(arg1), prefix="inv", template_override=tpl_arg)
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "invoice"}))
        elif cmd == "preview_bulk_invoices":
            ids = [int(x.strip()) for x in arg1.split(",") if x.strip().isdigit()]
            tmp_out, all_pages = generate_bulk_for_preview(generate_invoice_pdf, ids, prefix="bulk_invoices")
            print(json.dumps({"success": True, "path": tmp_out, "pages": all_pages, "total_pages": len(all_pages), "type": "invoice"}))
        elif cmd == "delivery":
            out = generate_delivery_pdf(int(arg1))
            print(json.dumps({"success": True, "path": out, "type": "delivery"}))
        elif cmd == "preview_delivery":
            out, pages = generate_for_preview(generate_delivery_pdf, int(arg1), prefix="dc")
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "delivery"}))
        elif cmd == "preview_bulk_deliveries":
            ids = [int(x.strip()) for x in arg1.split(",") if x.strip().isdigit()]
            tmp_out, all_pages = generate_bulk_for_preview(generate_delivery_pdf, ids, prefix="bulk_deliveries")
            print(json.dumps({"success": True, "path": tmp_out, "pages": all_pages, "total_pages": len(all_pages), "type": "delivery"}))
        elif cmd == "statement":
            c_name = arg1
            f_date = sys.argv[3] if len(sys.argv) > 3 else None
            t_date = sys.argv[4] if len(sys.argv) > 4 else None
            out = generate_statement_pdf(c_name, f_date, t_date)
            print(json.dumps({"success": True, "path": out, "type": "statement"}))
        elif cmd == "preview_statement":
            c_name = arg1
            f_date = sys.argv[3] if len(sys.argv) > 3 else None
            t_date = sys.argv[4] if len(sys.argv) > 4 else None
            out, pages = generate_for_preview(generate_statement_pdf, c_name, f_date, t_date, prefix="stmt")
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "statement"}))
        elif cmd == "artwork":
            src_type = arg1
            if os.path.exists(src_type) and src_type.endswith(".json"):
                with open(src_type, "r", encoding="utf-8") as f:
                    items = json.load(f)
                out = generate_design_artwork_from_items_pdf(items)
            else:
                src_id = int(sys.argv[3]) if len(sys.argv) > 3 else 0
                out = generate_design_artwork_pdf(src_type, src_id)
            print(json.dumps({"success": True, "path": out, "type": "artwork"}))
        elif cmd == "preview_artwork":
            src_type = arg1
            if os.path.exists(src_type) and src_type.endswith(".json"):
                with open(src_type, "r", encoding="utf-8") as f:
                    items = json.load(f)
                out, pages = generate_for_preview(generate_design_artwork_from_items_pdf, items, prefix="artwork")
            else:
                src_id = int(sys.argv[3]) if len(sys.argv) > 3 else 0
                out, pages = generate_for_preview(generate_design_artwork_pdf, src_type, src_id, prefix="artwork")
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "artwork"}))
        elif cmd == "artwork_items":
            json_file = arg1
            with open(json_file, "r", encoding="utf-8") as f:
                items = json.load(f)
            out = generate_design_artwork_from_items_pdf(items)
            print(json.dumps({"success": True, "path": out, "type": "artwork"}))
        elif cmd == "preview_artwork_items":
            json_file = arg1
            with open(json_file, "r", encoding="utf-8") as f:
                items = json.load(f)
            out, pages = generate_for_preview(generate_design_artwork_from_items_pdf, items, prefix="artwork")
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "artwork"}))
        elif cmd == "quotation":
            c_name = arg1
            gst_txt = sys.argv[3] if len(sys.argv) > 3 else "0%"
            out = generate_quotation_pdf(c_name, gst_txt)
            print(json.dumps({"success": True, "path": out, "type": "quotation"}))
        elif cmd == "preview_quotation":
            c_name = arg1
            gst_txt = sys.argv[3] if len(sys.argv) > 3 else "0%"
            out, pages = generate_for_preview(generate_quotation_pdf, c_name, gst_txt, prefix="quote")
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "quotation"}))
        elif cmd == "monthly_report":
            try:
                from monthly_report_service import MonthlyReportService
            except ImportError:
                from services.monthly_report_service import MonthlyReportService
            y = int(arg1)
            m = int(sys.argv[3]) if len(sys.argv) > 3 else datetime.now().month
            out_p = sys.argv[4] if len(sys.argv) > 4 else None
            out = MonthlyReportService.generate_monthly_report(y, m, out_p)
            print(json.dumps({"success": True, "path": out, "type": "monthly_report"}))
        elif cmd == "preview_monthly_report":
            try:
                from monthly_report_service import MonthlyReportService
            except ImportError:
                from services.monthly_report_service import MonthlyReportService
            y = int(arg1)
            m = int(sys.argv[3]) if len(sys.argv) > 3 else datetime.now().month
            out, pages = generate_for_preview(MonthlyReportService.generate_monthly_report, y, m, prefix="mrep")
            print(json.dumps({"success": True, "path": out, "pages": pages, "total_pages": len(pages), "type": "monthly_report"}))
        elif cmd == "save_design_webp":
            src_p = os.path.abspath(arg1)
            tgt_p = os.path.abspath(sys.argv[3])
            os.makedirs(os.path.dirname(tgt_p), exist_ok=True)
            with PILImage.open(src_p) as im:
                if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                    im_out = im.convert("RGBA")
                else:
                    im_out = im.convert("RGB")
                if max(im_out.width, im_out.height) > 680:
                    im_out.thumbnail((680, 680), PILImage.Resampling.LANCZOS)
                im_out.save(tgt_p, "WEBP", quality=95, method=6)
            print(json.dumps({"success": True, "path": tgt_p, "type": "design_webp"}))
        else:
            print(json.dumps({"success": False, "error": f"Unknown command: {cmd}"}))
            sys.exit(1)
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
