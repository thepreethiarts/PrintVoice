"""
DVoice V4.0 Productivity & Invoicing Tools Service
Handles:
1. PDF Hub: inspect, scan system PDFs, merge PDFs
2. Tools Quotation: render A4 Quotation PDF + PNG previews
3. Payment Reminder: generate formal Outstanding Balance Reminder PDF
"""

import sys
import os
import json
import re
from pathlib import Path
from datetime import datetime

_this_dir = os.path.dirname(os.path.abspath(__file__))
_parent_dir = os.path.dirname(_this_dir)
if _this_dir not in sys.path:
    sys.path.insert(0, _this_dir)
if _parent_dir not in sys.path:
    sys.path.insert(0, _parent_dir)

import fitz
from reportlab.lib import colors as r_colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Table, TableStyle, SimpleDocTemplate, Paragraph, Spacer
from reportlab.pdfgen import canvas
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.lib.utils import ImageReader
from PIL import Image as PILImage

from pdf_generator import (
    ROOT_DIR,
    REPORTLAB_FONT,
    draw_logo_in_box,
    get_db_connection,
    get_settings,
    format_rate,
    format_dd_mm_yyyy,
    pdf_to_preview_base64_pages,
)


def _num_to_words_under_1000(n: int) -> str:
    ones = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen",
    ]
    tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighthy" if False else "Eighty", "Ninety"]
    parts = []
    if n >= 100:
        parts.append(ones[n // 100] + " Hundred")
        n %= 100
    if n >= 20:
        parts.append(tens[n // 10])
        if n % 10:
            parts.append(ones[n % 10])
    elif n > 0:
        parts.append(ones[n])
    return " ".join(parts)


def number_to_rupees_words(amount) -> str:
    try:
        val = int(round(float(amount or 0)))
    except Exception:
        val = 0
    if val <= 0:
        return "Rupees Zero Only"

    parts = []
    crore = val // 10000000
    val %= 10000000
    lakh = val // 100000
    val %= 100000
    thousand = val // 1000
    rem = val % 1000

    if crore:
        parts.append(_num_to_words_under_1000(crore) + " Crore")
    if lakh:
        parts.append(_num_to_words_under_1000(lakh) + " Lakh")
    if thousand:
        parts.append(_num_to_words_under_1000(thousand) + " Thousand")
    if rem:
        parts.append(_num_to_words_under_1000(rem))

    return "Rupees " + " ".join(parts).strip() + " Only"


def format_inr(value, decimals: int = 2, prefix: str = "Rs. ") -> str:
    try:
        num = float(value or 0.0)
    except Exception:
        num = 0.0
    neg = num < 0
    num = abs(num)
    s = f"{num:.{decimals}f}"
    if "." in s:
        int_part, dec_part = s.split(".")
        dec_str = f".{dec_part}"
    else:
        int_part, dec_str = s, ""

    if len(int_part) > 3:
        last3 = int_part[-3:]
        rest = int_part[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        int_fmt = ",".join(groups) + "," + last3
    else:
        int_fmt = int_part

    sign = "-" if neg else ""
    return f"{sign}{prefix}{int_fmt}{dec_str}"


def _format_size(sz_bytes: int) -> str:
    if sz_bytes >= 1024 * 1024:
        return f"{sz_bytes / (1024 * 1024):.1f} MB"
    return f"{max(1, sz_bytes // 1024)} KB"


def inspect_pdf_file(path_str: str) -> dict | None:
    p = Path(path_str)
    if not p.exists() or not p.is_file() or p.suffix.lower() != ".pdf":
        return None
    try:
        st = p.stat()
        mtime_dt = datetime.fromtimestamp(st.st_mtime)
        pages = 0
        try:
            doc = fitz.open(str(p))
            pages = len(doc)
            doc.close()
        except Exception:
            pages = 0
        return {
            "path": str(p.resolve()),
            "name": p.name,
            "modified": mtime_dt.strftime("%d-%m-%Y %H:%M"),
            "modified_ts": st.st_mtime,
            "pages": pages,
            "size_bytes": st.st_size,
            "size_str": _format_size(st.st_size),
        }
    except Exception:
        return None


def inspect_pdfs(paths: list[str]) -> list[dict]:
    results = []
    for raw in paths:
        info = inspect_pdf_file(raw)
        if info:
            results.append(info)
    return results


def _settings_dir(key: str, *fallback_parts: str) -> Path:
    settings = get_settings()
    val = str(settings.get(key) or "").strip()
    if val:
        return Path(val)
    folder = str(settings.get("Folder") or "").strip()
    if folder and fallback_parts:
        return Path(folder).joinpath(*fallback_parts)
    if fallback_parts:
        return ROOT_DIR.joinpath(*fallback_parts)
    return ROOT_DIR


def scan_system_pdfs(limit: int = 100) -> list[dict]:
    settings = get_settings()
    inv_dir = _settings_dir("invoice_pdf", "pdf")
    stmt_dir = _settings_dir("statements", "statements")
    design_pdf_dir = _settings_dir("design_pdf", "designs_pdf")
    base_folder = Path(str(settings.get("Folder") or "").strip()) if str(settings.get("Folder") or "").strip() else inv_dir.parent

    candidates = [
        inv_dir,
        inv_dir / "invoices",
        inv_dir / "deliveries",
        inv_dir / "delieveries",
        inv_dir / "statements",
        inv_dir / "designs_pdf",
        inv_dir / "Payment Receipts",
        inv_dir / "Payment_Reminders",
        inv_dir / "Quotation",
        stmt_dir,
        design_pdf_dir,
        base_folder / "Payment Receipts",
        base_folder / "Quotation",
        ROOT_DIR / "invoices",
        ROOT_DIR / "deliveries",
        ROOT_DIR / "statements",
        ROOT_DIR / "Quotation",
    ]

    seen_paths = set()
    found = []
    for folder in candidates:
        if not folder.exists() or not folder.is_dir():
            continue
        try:
            for item in folder.iterdir():
                if item.is_file() and item.suffix.lower() == ".pdf":
                    norm = str(item.resolve()).lower()
                    if norm not in seen_paths:
                        seen_paths.add(norm)
                        try:
                            st = item.stat()
                            found.append((st.st_mtime, item))
                        except Exception:
                            pass
        except Exception:
            pass

    found.sort(key=lambda x: x[0], reverse=True)
    out = []
    for _, p in found[:limit]:
        info = inspect_pdf_file(str(p))
        if info:
            out.append(info)
    return out


def merge_pdfs(paths: list[str], output_name: str) -> dict:
    if not paths:
        raise ValueError("Please provide at least one PDF file to merge.")

    out_dir = _settings_dir("invoice_pdf", "merged_pdfs")
    try:
        out_dir.mkdir(parents=True, exist_ok=True)
    except Exception:
        out_dir = ROOT_DIR / "merged_pdfs"
        out_dir.mkdir(parents=True, exist_ok=True)

    clean_name = "".join(c for c in (output_name or "").strip() if c.isalnum() or c in (" ", "_", "-", "."))
    if not clean_name:
        clean_name = f"Merged_Bills_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
    if not clean_name.lower().endswith(".pdf"):
        clean_name += ".pdf"

    out_path = out_dir / clean_name

    merged_doc = fitz.open()
    total_pages = 0
    try:
        for fp in paths:
            p = Path(fp)
            if not p.exists():
                raise FileNotFoundError(f"File not found: {fp}")
            src = fitz.open(str(p))
            try:
                total_pages += len(src)
                merged_doc.insert_pdf(src)
            finally:
                src.close()
        merged_doc.save(str(out_path))
    finally:
        merged_doc.close()

    return {
        "success": True,
        "path": str(out_path.resolve()),
        "pages": total_pages,
        "name": out_path.name,
    }


def render_tool_quotation(payload: dict) -> dict:
    co_name = (payload.get("company") or "GARVI SCREEN PRINTING").strip()
    c_name = (payload.get("client_name") or "Valued Client").strip() or "Valued Client"
    tax_mode = payload.get("tax_mode") or "GST 5% (CGST 2.5% + SGST 2.5%)"
    items = payload.get("items") or []
    q_no = str(payload.get("quotation_no") or "Q-001").strip()
    date_iso = payload.get("date") or datetime.now().strftime("%Y-%m-%d")

    subtotal = round(sum(float(it.get("amount") or 0.0) for it in items), 2)
    tm_low = str(tax_mode or "").lower()
    if "non-tax" in tm_low or "non tax" in tm_low or "regular" in tm_low:
        cgst_rate, sgst_rate = 0.0, 0.0
    else:
        m_pct = re.search(r"(\d+(?:\.\d+)?)\s*%", tm_low)
        if not m_pct:
            m_pct = re.search(r"gst\s*[-:]?\s*(\d+(?:\.\d+)?)", tm_low)
        total_pct = float(m_pct.group(1)) if m_pct else 0.0
        if total_pct > 0:
            cgst_rate = round(total_pct / 2.0, 4)
            sgst_rate = round(total_pct / 2.0, 4)
        else:
            cgst_rate, sgst_rate = 0.0, 0.0

    if cgst_rate > 0 or sgst_rate > 0:
        cgst = round(subtotal * (cgst_rate / 100.0), 2)
        sgst = round(subtotal * (sgst_rate / 100.0), 2)
        is_tax = True
    else:
        cgst, sgst = 0.0, 0.0
        is_tax = False

    raw_grand = subtotal + cgst + sgst
    grand_total = float(round(raw_grand))
    round_off = round(grand_total - raw_grand, 2)
    words = number_to_rupees_words(grand_total)

    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT * FROM clients WHERE LOWER(client_name) = LOWER(?)", (c_name,))
    client_row = c.fetchone()
    client = dict(client_row) if client_row else {}

    c.execute(
        """
        SELECT logo, company, add1, add2, city, phone_no, email, gst, bank, ac_no, ac_name, ifsc, upi, hsn
        FROM profile WHERE UPPER(company) = UPPER(?) LIMIT 1
        """,
        (co_name,),
    )
    prof_row = c.fetchone()
    if not prof_row:
        profile_type = "Tax Invoice" if is_tax else "Regular Invoice"
        c.execute(
            """
            SELECT logo, company, add1, add2, city, phone_no, email, gst, bank, ac_no, ac_name, ifsc, upi, hsn
            FROM profile WHERE profile = ? LIMIT 1
            """,
            (profile_type,),
        )
        prof_row = c.fetchone()
    conn.close()

    prof = dict(prof_row) if prof_row else {
        "company": co_name,
        "add1": "42, ARULJOTHI NAGAR",
        "add2": "NEAR RTO GROUND",
        "city": "TIRUPUR",
        "phone_no": "9791266686",
        "email": "thepreethiarts@gmail.com",
        "gst": "33BCYPR5025B1ZJ" if is_tax else "",
        "bank": "Union Bank of India",
        "ac_no": "049521010000034",
        "ac_name": "Preethi Arts",
        "ifsc": "UBIN0904953",
        "upi": "9791266686@upi",
        "hsn": "998314",
    }

    mode = payload.get("mode") or "save"
    explicit_out = payload.get("out_path")
    if explicit_out:
        target_path = Path(explicit_out)
        target_path.parent.mkdir(parents=True, exist_ok=True)
    elif mode == "preview":
        cache_dir = ROOT_DIR / "cache"
        cache_dir.mkdir(parents=True, exist_ok=True)
        target_path = cache_dir / "quotation_preview.pdf"
    else:
        inv_dir = _settings_dir("invoice_pdf", "pdf")
        quote_dir = inv_dir / "Quotation"
        try:
            quote_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            quote_dir = ROOT_DIR / "Quotation"
            quote_dir.mkdir(parents=True, exist_ok=True)
        clean_c = "".join(ch for ch in c_name if ch.isalnum() or ch in (" ", "_")).strip().replace(" ", "_")
        target_path = quote_dir / f"Quotation_{q_no}_{clean_c or 'Client'}.pdf"

    cnv = canvas.Canvas(str(target_path), pagesize=A4)
    cnv.setTitle(f"Quotation {q_no}")

    # Outer Border & Dividers (matching generate_invoice_pdf with S.No column)
    cnv.setLineWidth(1)
    cnv.rect(42, 46, 510, 749)
    cnv.rect(42, 639, 510, 19, fill=1)

    cnv.line(42, 724, 552, 724)
    cnv.line(42, 209, 552, 209)
    cnv.line(42, 121, 552, 121)
    cnv.line(379, 193, 552, 193)
    cnv.line(379, 137, 552, 137)

    # Table vertical dividers (including S.No column at 76)
    cnv.line(76, 209, 76, 640)
    cnv.line(276, 209, 276, 640)
    cnv.line(325, 209, 325, 640)
    cnv.line(379, 121, 379, 640)
    cnv.line(448, 209, 448, 640)
    cnv.line(470, 209, 470, 640)
    cnv.line(499, 209, 499, 640)
    cnv.line(155, 731, 155, 788)

    logo_path = prof.get("logo") or ""
    draw_logo_in_box(cnv, logo_path, 75, 745, 45, 45, center_in_box=False)

    company_display = prof.get("company") or co_name
    cnv.setFont(REPORTLAB_FONT, 11)
    if company_display:
        cnv.drawString(98 - (stringWidth(company_display, REPORTLAB_FONT, 11) / 2), 729, company_display)

    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(164, 777, str(prof.get("add1") or ""))
    cnv.drawString(164, 762, f"{prof.get('add2') or ''}, {prof.get('city') or ''}".strip(", "))
    cnv.drawString(164, 748, str(prof.get("phone_no") or ""))
    cnv.drawString(164, 734, str(prof.get("email") or ""))

    doc_title = "Quotation"
    cnv.setFont(REPORTLAB_FONT, 14)
    cnv.drawString(538 - stringWidth(doc_title, REPORTLAB_FONT, 14), 778, doc_title)

    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(410, 762, "Date : ")
    date_display = format_dd_mm_yyyy(date_iso)
    cnv.drawString(538 - stringWidth(date_display, REPORTLAB_FONT, 9), 762, date_display)

    cnv.drawString(410, 747, "Quotation No : ")
    cnv.setFont(REPORTLAB_FONT, 11)
    cnv.drawString(538 - stringWidth(q_no, REPORTLAB_FONT, 11), 747, q_no)

    if is_tax and prof.get("gst"):
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(410, 731, "GSTN : ")
        cnv.drawString(538 - stringWidth(prof["gst"], REPORTLAB_FONT, 9), 731, prof["gst"])

    # Client Info
    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(52, 709, "To :")
    cnv.setFont(REPORTLAB_FONT, 15)
    cnv.drawString(79, 699, c_name)

    client_gstn = (client.get("gstn") or "").strip()
    if is_tax and client_gstn and client_gstn.lower() not in ("non gst", "nongst", "none", "-"):
        cnv.setFont(REPORTLAB_FONT, 9)
        cnv.drawString(79, 680, "GSTN:")
        cnv.drawString(79 + stringWidth("GSTN:", REPORTLAB_FONT, 9) + 5, 680, client_gstn)

    from pdf_generator import format_client_address_lines
    addr_lines = format_client_address_lines(client)
    addr_ys = [709, 696, 683, 670]
    cnv.setFont(REPORTLAB_FONT, 9)
    for idx_line, line_txt in enumerate(addr_lines[:4]):
        cnv.drawString(538 - stringWidth(line_txt, REPORTLAB_FONT, 9), addr_ys[idx_line], line_txt)

    # Table Header (White on Black)
    cnv.setFillColor(r_colors.white)
    cnv.setFont(REPORTLAB_FONT, 9.5)
    cnv.drawString(50, 646, "S.No")
    cnv.drawString(147, 646, "File Name")
    cnv.drawString(285, 646, "Details")
    cnv.drawString(335, 646, "Format")
    cnv.drawString(404, 646, "Size")
    cnv.drawString(450, 646, "Col")
    cnv.drawString(473, 646, "Rate")
    cnv.drawString(507, 646, "Amount")

    table_rows = []
    sno_counter = 0
    for it in items:
        fn_val = str(it.get("file_name") or "").strip()
        if fn_val:
            sno_counter += 1
            sno_val = str(sno_counter)
        else:
            sno_val = ""
        det_val = str(it.get("details") or "").strip()
        fmt_val = str(it.get("format_name") or it.get("format") or "").strip()
        w_val = str(it.get("size_w") if it.get("size_w") is not None else "")
        h_val = str(it.get("size_h") if it.get("size_h") is not None else "")
        x_val = "X" if (w_val and h_val) else ""
        col_val = str(it.get("color") if it.get("color") is not None else "")
        rate_val = format_rate(it.get("rate"))
        amt = float(it.get("amount") or 0.0)
        amt_val = f"{amt:.2f}"
        table_rows.append([sno_val, fn_val, det_val, fmt_val, w_val, x_val, h_val, col_val, rate_val, amt_val])

    if not table_rows:
        table_rows.append(["", "", "", "", "", "", "", "", "", ""])

    col_widths = [34, 199, 49, 54, 27, 15, 27, 22, 29, 53]
    tbl = Table(table_rows, colWidths=col_widths)
    tbl.setStyle(TableStyle([
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("ALIGN", (1, 0), (1, -1), "LEFT"),
        ("ALIGN", (2, 0), (7, -1), "CENTER"),
        ("ALIGN", (8, 0), (9, -1), "RIGHT"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("FONTNAME", (0, 0), (-1, -1), REPORTLAB_FONT),
    ]))
    tbl.wrapOn(cnv, 0, 0)
    tbl.drawOn(cnv, 42, 639 - tbl._height)

    # Bank Details
    cnv.setFillColor(r_colors.black)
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

    # Summary Totals
    cnv.setFont(REPORTLAB_FONT, 11)
    cnv.drawString(420, 197, "Sub Total")
    sub_str = f"{subtotal:.2f}"
    cnv.drawString(547 - stringWidth(sub_str, REPORTLAB_FONT, 11), 197, sub_str)

    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.drawString(420, 182, "Adjustments")
    cnv.drawString(547 - stringWidth("0.00", REPORTLAB_FONT, 9), 182, "0.00")

    if is_tax:
        cnv.drawString(420, 168, "SGST")
        cnv.drawString(451, 168, f"{sgst_rate:g}%")
        cnv.drawString(547 - stringWidth(f"{sgst:.2f}", REPORTLAB_FONT, 9), 168, f"{sgst:.2f}")

        cnv.drawString(420, 155, "CGST")
        cnv.drawString(451, 155, f"{cgst_rate:g}%")
        cnv.drawString(547 - stringWidth(f"{cgst:.2f}", REPORTLAB_FONT, 9), 155, f"{cgst:.2f}")

    cnv.drawString(420, 142, "Round Off")
    round_str = f"{round_off:.2f}"
    cnv.drawString(547 - stringWidth(round_str, REPORTLAB_FONT, 9), 142, round_str)

    cnv.setFont(REPORTLAB_FONT, 12)
    cnv.drawString(394, 125, "Grand Total")
    gt_str = f"{grand_total:.2f}"
    cnv.drawString(547 - stringWidth(gt_str, REPORTLAB_FONT, 12), 125, gt_str)

    cnv.setFont(REPORTLAB_FONT, 9)
    cnv.setFillColor(r_colors.gray)
    cnv.drawString(52, 110, "Notes")

    cnv.setFillColor(r_colors.black)
    cnv.setFont(REPORTLAB_FONT, 9.5)
    cnv.drawString(56, 56, words)

    cnv.setFont(REPORTLAB_FONT, 8)
    cnv.drawString(462, 52, "Authorized Signature")

    cnv.setFont(REPORTLAB_FONT, 10.5)
    sign_x = 595 - 49 - stringWidth(company_display, REPORTLAB_FONT, 10.5)
    cnv.drawString(sign_x, 107, company_display)
    cnv.drawString(sign_x - 20, 107, "For")

    cnv.setFont(REPORTLAB_FONT, 7.5)
    cnv.setFillColor(r_colors.HexColor("#64748B"))
    footer_text = "Invoice Software Developed by Garvi Infotech, Ph: 9791266686"
    cnv.drawString(552 - stringWidth(footer_text, REPORTLAB_FONT, 7.5), 35, footer_text)

    cnv.save()

    pages = []
    if payload.get("render_preview"):
        pages = pdf_to_preview_base64_pages(str(target_path), dpi=150)

    return {
        "success": True,
        "path": str(target_path.resolve()),
        "pages": pages,
        "total_pages": len(pages),
        "quotation_no": q_no,
        "date": date_iso,
        "company": company_display,
        "client_name": c_name,
        "subtotal": subtotal,
        "cgst": cgst,
        "sgst": sgst,
        "round_off": round_off,
        "grand_total": grand_total,
        "amount_in_words": words,
    }


def generate_reminder_pdf(payload: dict) -> dict:
    c_name = (payload.get("client_name") or "").strip()
    if not c_name:
        raise ValueError("Client name is required.")

    bal = float(payload.get("balance") or 0.0)
    phone = payload.get("phone") or "-"
    gst = payload.get("gst") or "Non GST"
    is_gst = bool(payload.get("is_gst")) or (gst.upper() not in ("NON GST", "NONE", "-", ""))
    prof_type = "Tax Invoice" if is_gst else "Regular Invoice"

    co_info = {}
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT company, phone_no, email, add1, add2, city, gst, bank, ac_no, ac_name, ifsc, upi, logo FROM profile WHERE profile = ?",
            (prof_type,),
        )
        row = cur.fetchone()
        if row:
            co_info = dict(row)
    finally:
        conn.close()

    co_name = co_info.get("company") or "GARVI SCREEN PRINTING"
    co_phone = co_info.get("phone_no") or ""
    co_email = co_info.get("email") or ""
    co_addr = f"{co_info.get('add1', '')}, {co_info.get('add2', '')}, {co_info.get('city', 'Tirupur')}".strip(", ")
    co_gst = co_info.get("gst") or ""

    inv_dir = _settings_dir("invoice_pdf", "pdf")
    slip_dir = inv_dir / "Payment_Reminders"
    try:
        slip_dir.mkdir(parents=True, exist_ok=True)
    except Exception:
        slip_dir = ROOT_DIR / "Payment_Reminders"
        slip_dir.mkdir(parents=True, exist_ok=True)

    clean_name = "".join(ch for ch in c_name if ch.isalnum() or ch in (" ", "_")).strip().replace(" ", "_")
    out_path = slip_dir / f"Payment_Reminder_{clean_name or 'Client'}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
    today_str = datetime.now().strftime("%d-%m-%Y")

    doc = SimpleDocTemplate(str(out_path), pagesize=A4, leftMargin=35, rightMargin=35, topMargin=30, bottomMargin=30)
    styles = getSampleStyleSheet()
    story = []

    title_style = ParagraphStyle(
        "Title", parent=styles["Heading1"], fontSize=16, leading=20,
        fontName="Helvetica-Bold", textColor=r_colors.HexColor("#0F172A"), alignment=1,
    )
    sub_style = ParagraphStyle("Sub", parent=styles["Normal"], fontSize=8.5, leading=11, textColor=r_colors.HexColor("#475569"))
    body_style = ParagraphStyle("Body", parent=styles["Normal"], fontSize=9.5, leading=14, textColor=r_colors.HexColor("#1E293B"))
    bold_style = ParagraphStyle(
        "Bold", parent=styles["Normal"], fontSize=9.5, leading=14,
        fontName="Helvetica-Bold", textColor=r_colors.HexColor("#0F172A"),
    )

    co_header_html = f"<b>{co_name}</b><br/>{co_addr}<br/>Ph: {co_phone} • Email: {co_email}"
    if co_gst:
        co_header_html += f" • GSTIN: {co_gst}"

    t_hdr = Table([[Paragraph(co_header_html, sub_style)]], colWidths=[525])
    t_hdr.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("LINEBELOW", (0, 0), (-1, -1), 1, r_colors.HexColor("#CBD5E1")),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(t_hdr)
    story.append(Spacer(1, 10))
    story.append(Paragraph("<b>PAYMENT OUTSTANDING REMINDER</b>", title_style))
    story.append(Spacer(1, 10))

    meta_data = [[
        Paragraph(f"<b>To:</b><br/><b>{c_name}</b><br/>Phone: {phone}<br/>GSTIN: {gst}", body_style),
        Paragraph(f"<b>Date:</b> {today_str}<br/><b>Status:</b> Outstanding Balance Due", body_style),
    ]]
    t_meta = Table(meta_data, colWidths=[340, 185])
    t_meta.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), r_colors.HexColor("#F8FAFC")),
        ("BOX", (0, 0), (-1, -1), 0.5, r_colors.HexColor("#CBD5E1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(t_meta)
    story.append(Spacer(1, 12))

    msg_p1 = (
        f"Dear {c_name},<br/><br/>"
        f"Greetings from <b>{co_name}</b>. This is a gentle reminder that an outstanding balance of "
        f"<b>{format_inr(bal, 2, prefix='Rs. ')}</b> is currently pending on your account as of "
        f"<b>{today_str}</b>.<br/><br/>"
        f"Kindly arrange to clear the pending balance at your earliest convenience. "
        f"Please share the payment reference or transaction screenshot after transfer."
    )
    story.append(Paragraph(msg_p1, body_style))
    story.append(Spacer(1, 14))

    amt_style = ParagraphStyle(
        "Amt", parent=bold_style, fontSize=13, textColor=r_colors.HexColor("#DC2626"), alignment=2
    )
    t_due = Table([[
        Paragraph("<b>TOTAL OUTSTANDING BALANCE:</b>", bold_style),
        Paragraph(f"<b>{format_inr(bal, 2, prefix='Rs. ')}</b>", amt_style),
    ]], colWidths=[320, 205])
    t_due.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), r_colors.HexColor("#FEF2F2")),
        ("BOX", (0, 0), (-1, -1), 1.0, r_colors.HexColor("#F87171")),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(t_due)
    story.append(Spacer(1, 12))

    bank_data = [
        [Paragraph("<b>Bank Transfer (NEFT / RTGS / UPI) Details:</b>", bold_style), ""],
        [Paragraph(f"Bank Name: {co_info.get('bank', 'IDBI BANK')}", body_style), Paragraph(f"A/C No: {co_info.get('ac_no', '0113102000099332')}", body_style)],
        [Paragraph(f"IFSC Code: {co_info.get('ifsc', 'IBKL0000113')}", body_style), Paragraph(f"UPI ID: {co_info.get('upi', '9942183683')}", body_style)],
    ]
    t_bank = Table(bank_data, colWidths=[260, 265])
    t_bank.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), r_colors.HexColor("#EEF2FF")),
        ("BOX", (0, 0), (-1, -1), 0.5, r_colors.HexColor("#C7D2FE")),
        ("SPAN", (0, 0), (1, 0)),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(t_bank)
    story.append(Spacer(1, 14))

    t_sign = Table([[
        Paragraph("<i>Thank you for your business.</i>", sub_style),
        Paragraph(f"<b>For {co_name}</b><br/><br/>Authorized Signatory", ParagraphStyle("R", parent=body_style, alignment=2)),
    ]], colWidths=[300, 225])
    t_sign.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEABOVE", (0, 0), (-1, -1), 0.5, r_colors.HexColor("#E2E8F0")),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(t_sign)
    doc.build(story)

    return {"success": True, "path": str(out_path.resolve())}


def direct_print(payload: dict) -> dict:
    """Directly prints PDF pages or rendered PNG page data URLs to a Windows printer without a browser dialog."""
    import base64
    import io
    import win32print
    import win32gui
    import win32ui
    import win32con
    from PIL import ImageWin

    req_printer = (payload.get("printer_name") or "").strip()
    if not req_printer or req_printer.lower() in ("system", "default", "default printer", "default system printer"):
        target_printer = win32print.GetDefaultPrinter()
    else:
        target_printer = req_printer

    if not target_printer:
        raise ValueError("No default Windows printer is configured.")

    paper_map = {
        "A4": win32con.DMPAPER_A4,
        "A5": win32con.DMPAPER_A5,
        "LETTER": win32con.DMPAPER_LETTER,
        "A3": win32con.DMPAPER_A3,
        "LEGAL": win32con.DMPAPER_LEGAL,
    }
    paper_key = str(payload.get("paper_size") or "A4").upper()
    orient_str = str(payload.get("orientation") or "portrait").lower()
    copies = max(1, min(999, int(payload.get("copies") or 1)))
    grayscale = bool(payload.get("grayscale"))
    auto_center = payload.get("auto_center", True)
    auto_rotate = payload.get("auto_rotate", True)
    sizing_mode = str(payload.get("sizing_mode") or "fit").lower()
    custom_scale = max(10.0, min(500.0, float(payload.get("custom_scale") or 100.0))) / 100.0
    multi_enabled = bool(payload.get("multi_enabled"))
    multi_pages = max(2, int(payload.get("multi_pages") or 2))
    multi_order = str(payload.get("multi_order") or "horizontal").lower()
    multi_border = bool(payload.get("multi_border"))
    doc_title = str(payload.get("doc_title") or "DVoice Document").strip() or "DVoice Document"
    page_indices = payload.get("page_indices")

    # Configure printer DEVMODE
    h_printer = win32print.OpenPrinter(target_printer)
    try:
        p_info = win32print.GetPrinter(h_printer, 2)
        devmode = p_info["pDevMode"]
        if paper_key in paper_map:
            devmode.PaperSize = paper_map[paper_key]
            devmode.Fields |= win32con.DM_PAPERSIZE
        devmode.Orientation = win32con.DMORIENT_LANDSCAPE if orient_str == "landscape" else win32con.DMORIENT_PORTRAIT
        devmode.Fields |= win32con.DM_ORIENTATION
        if grayscale:
            devmode.Color = win32con.DMCOLOR_MONOCHROME
            devmode.Fields |= win32con.DM_COLOR
    finally:
        win32print.ClosePrinter(h_printer)

    hdc_raw = win32gui.CreateDC("WINSPOOL", target_printer, devmode)
    h_dc = win32ui.CreateDCFromHandle(hdc_raw)

    try:
        phys_w = max(100, h_dc.GetDeviceCaps(win32con.HORZRES))
        phys_h = max(100, h_dc.GetDeviceCaps(win32con.VERTRES))
        dpi_x = max(72, h_dc.GetDeviceCaps(win32con.LOGPIXELSX))
        dpi_y = max(72, h_dc.GetDeviceCaps(win32con.LOGPIXELSY))
        render_dpi = min(300, max(150, dpi_x))

        # Collect source page images (prefer PDF at crisp printer DPI, fallback to pages_b64)
        src_images = []
        pdf_path = (payload.get("pdf_path") or "").strip()
        if pdf_path and os.path.exists(pdf_path):
            pdf_doc = fitz.open(pdf_path)
            try:
                all_idx = list(range(len(pdf_doc)))
                chosen = [int(i) for i in page_indices if 0 <= int(i) < len(pdf_doc)] if isinstance(page_indices, list) and page_indices else all_idx
                for idx in chosen:
                    pix = pdf_doc.load_page(idx).get_pixmap(dpi=render_dpi, alpha=False)
                    im = PILImage.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
                    src_images.append(im)
            finally:
                pdf_doc.close()
        else:
            pages_b64 = payload.get("pages_b64") or []
            chosen = [int(i) for i in page_indices if 0 <= int(i) < len(pages_b64)] if isinstance(page_indices, list) and page_indices else list(range(len(pages_b64)))
            for idx in chosen:
                raw_url = str(pages_b64[idx] or "")
                b64_part = raw_url.split(",", 1)[1] if "," in raw_url else raw_url
                im = PILImage.open(io.BytesIO(base64.b64decode(b64_part))).convert("RGB")
                src_images.append(im)

        if not src_images:
            raise ValueError("No document pages found to print.")

        if grayscale:
            src_images = [im.convert("L").convert("RGB") for im in src_images]

        margin_x = int(5.0 / 25.4 * dpi_x)
        margin_y = int(5.0 / 25.4 * dpi_y)
        print_w = max(100, phys_w - 2 * margin_x)
        print_h = max(100, phys_h - 2 * margin_y)

        sheets_to_print = []
        if multi_enabled:
            expanded = []
            for im in src_images:
                for _ in range(copies):
                    expanded.append(im)

            if multi_pages == 2:
                cols, rows = (2, 1) if orient_str == "landscape" else (1, 2)
            elif multi_pages == 4:
                cols, rows = 2, 2
            elif multi_pages == 6:
                cols, rows = (3, 2) if orient_str == "landscape" else (2, 3)
            else:
                cols, rows = 3, 3

            cell_w = print_w / cols
            cell_h = print_h / rows
            from PIL import ImageDraw
            for s_start in range(0, len(expanded), multi_pages):
                canvas_im = PILImage.new("RGB", (phys_w, phys_h), (255, 255, 255))
                draw = ImageDraw.Draw(canvas_im) if multi_border else None
                for cell_idx in range(multi_pages):
                    if s_start + cell_idx >= len(expanded):
                        break
                    im = expanded[s_start + cell_idx]
                    c_idx = (cell_idx % cols) if multi_order == "horizontal" else (cell_idx // rows)
                    r_idx = (cell_idx // cols) if multi_order == "horizontal" else (cell_idx % rows)
                    cx = int(margin_x + c_idx * cell_w + 4)
                    cy = int(margin_y + r_idx * cell_h + 4)
                    cw = max(10, int(cell_w - 8))
                    ch = max(10, int(cell_h - 8))
                    if draw:
                        draw.rectangle([cx, cy, cx + cw, cy + ch], outline=(148, 163, 184), width=2)
                    sf = min((cw * 0.96) / im.width, (ch * 0.96) / im.height)
                    tw, th = max(1, int(im.width * sf)), max(1, int(im.height * sf))
                    resized = im.resize((tw, th), PILImage.Resampling.LANCZOS)
                    px = cx + (cw - tw) // 2
                    py = cy + (ch - th) // 2
                    canvas_im.paste(resized, (px, py))
                sheets_to_print.append(canvas_im)
        else:
            paper_is_land = phys_w > phys_h
            for im in src_images:
                work_im = im
                if auto_rotate and (work_im.width > work_im.height) != paper_is_land:
                    work_im = work_im.rotate(90, expand=True)

                fit_scale = min(print_w / work_im.width, print_h / work_im.height)
                # Actual pixel size assuming ~150dpi/render_dpi mapped to printer DPI
                actual_scale = dpi_x / float(render_dpi) if pdf_path else (dpi_x / 150.0)

                if sizing_mode == "actual":
                    sf = actual_scale
                elif sizing_mode == "shrink":
                    sf = fit_scale if (work_im.width * actual_scale > print_w or work_im.height * actual_scale > print_h) else actual_scale
                elif sizing_mode == "custom":
                    sf = fit_scale * custom_scale
                else:
                    sf = fit_scale

                tw = max(1, int(work_im.width * sf))
                th = max(1, int(work_im.height * sf))
                resized = work_im.resize((tw, th), PILImage.Resampling.LANCZOS)

                canvas_im = PILImage.new("RGB", (phys_w, phys_h), (255, 255, 255))
                if auto_center:
                    px = (phys_w - tw) // 2
                    py = (phys_h - th) // 2
                else:
                    px = margin_x
                    py = margin_y

                # Crop safely if scaled larger than paper
                src_x = max(0, -px)
                src_y = max(0, -py)
                dst_x = max(0, px)
                dst_y = max(0, py)
                crop_w = min(tw - src_x, phys_w - dst_x)
                crop_h = min(th - src_y, phys_h - dst_y)
                if crop_w > 0 and crop_h > 0:
                    patch = resized.crop((src_x, src_y, src_x + crop_w, src_y + crop_h))
                    canvas_im.paste(patch, (dst_x, dst_y))

                for _ in range(copies):
                    sheets_to_print.append(canvas_im)

        h_dc.StartDoc(doc_title)
        try:
            for sheet_im in sheets_to_print:
                h_dc.StartPage()
                dib = ImageWin.Dib(sheet_im)
                dib.draw(h_dc.GetHandleOutput(), (0, 0, phys_w, phys_h))
                h_dc.EndPage()
        finally:
            h_dc.EndDoc()

        return {
            "success": True,
            "printer": target_printer,
            "sheets_printed": len(sheets_to_print),
            "copies": copies,
        }
    finally:
        try:
            h_dc.DeleteDC()
        except Exception:
            pass


def fetch_gst_due_dates() -> dict:
    """Fetch GST filing due dates from gst.gov.in with statutory CBIC schedule fallback (dd-mm-yyyy)."""
    import urllib.request
    from calendar import monthrange

    today = datetime.now().date()

    def next_monthly_date(day_num: int):
        y, m = today.year, today.month
        if today.day > day_num:
            m += 1
            if m > 12:
                m = 1
                y += 1
        d = min(day_num, monthrange(y, m)[1])
        return f"{d:02d}-{m:02d}-{y}"

    def next_quarterly_month_date(day_num: int):
        # Filing month after quarter end: Jan (Q3), Apr (Q4), Jul (Q1), Oct (Q2)
        filing_months = [1, 4, 7, 10]
        candidates = []
        for y in (today.year, today.year + 1):
            for fm in filing_months:
                d = min(day_num, monthrange(y, fm)[1])
                dt = datetime(y, fm, d).date()
                if dt >= today:
                    candidates.append(dt)
        chosen = candidates[0] if candidates else datetime(today.year, 4, day_num).date()
        return chosen.strftime("%d-%m-%Y")

    def next_annual_date():
        # GSTR-9 annual due date is 31st December
        y = today.year if (today.month < 12 or (today.month == 12 and today.day <= 31)) else today.year + 1
        return f"31-12-{y}"

    defaults = {
        "gstr1_monthly": next_monthly_date(11),
        "gstr1_qrmp": next_monthly_date(13),
        "gstr3b_monthly": next_monthly_date(20),
        "gstr3b_qrmp_cat1": next_quarterly_month_date(22),
        "gstr3b_qrmp_cat2": next_quarterly_month_date(24),
        "cmp_08": next_quarterly_month_date(18),
        "gstr_9": next_annual_date(),
    }

    source = "statutory"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36",
        "Accept": "text/html,application/json;q=0.9,*/*;q=0.8",
    }
    urls = [
        "https://www.gst.gov.in/",
        "https://www.gst.gov.in/help/helpmodules/",
    ]
    month_map = {
        "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
        "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
        "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
        "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
    }
    for url in urls:
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=5) as resp:
                html = resp.read().decode("utf-8", errors="ignore")
            if html and ("GSTR-1" in html or "GSTR-3B" in html or "CMP-08" in html):
                source = "gst.gov.in"
                patterns = {
                    "gstr1_monthly": r"GSTR[-\s]?1[^.\n]{0,120}?(\d{1,2})\s*(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s*(\d{4})",
                    "gstr3b_monthly": r"GSTR[-\s]?3B[^.\n]{0,120}?(\d{1,2})\s*(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s*(\d{4})",
                    "cmp_08": r"CMP[-\s]?08[^.\n]{0,120}?(\d{1,2})\s*(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s*(\d{4})",
                }
                for key, pat in patterns.items():
                    for m in re.finditer(pat, html, re.IGNORECASE):
                        d_i = int(m.group(1))
                        m_i = month_map.get(m.group(2).lower())
                        y_i = int(m.group(3))
                        if m_i and 1 <= d_i <= 31 and y_i >= today.year - 1:
                            try:
                                dt = datetime(y_i, m_i, d_i).date()
                                if dt >= today:
                                    defaults[key] = dt.strftime("%d-%m-%Y")
                                    break
                            except ValueError:
                                pass
                break
        except Exception:
            continue

    ordered = [
        {"return_name": k, "due_date": defaults[k]}
        for k in ("gstr1_monthly", "gstr1_qrmp", "gstr3b_monthly", "gstr3b_qrmp_cat1", "gstr3b_qrmp_cat2", "cmp_08", "gstr_9")
    ]
    return {"success": True, "source": source, "dates": ordered}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "Missing command"}))
        sys.exit(1)

    cmd = sys.argv[1].lower()
    try:
        raw_stdin = sys.stdin.read().lstrip("\ufeff").strip() if "--stdin" in sys.argv else ""
        payload = json.loads(raw_stdin) if raw_stdin else {}

        if cmd == "scan_system_pdfs":
            files = scan_system_pdfs(int(payload.get("limit", 100)))
            print(json.dumps({"success": True, "files": files}))
        elif cmd == "inspect_pdfs":
            files = inspect_pdfs(payload.get("paths") or [])
            print(json.dumps({"success": True, "files": files}))
        elif cmd == "merge_pdfs":
            res = merge_pdfs(payload.get("paths") or [], payload.get("output_name") or "")
            print(json.dumps(res))
        elif cmd == "render_tool_quotation":
            res = render_tool_quotation(payload)
            print(json.dumps(res))
        elif cmd == "generate_reminder_pdf":
            res = generate_reminder_pdf(payload)
            print(json.dumps(res))
        elif cmd == "direct_print":
            res = direct_print(payload)
            print(json.dumps(res))
        elif cmd == "fetch_gst_due_dates":
            res = fetch_gst_due_dates()
            print(json.dumps(res))
        else:
            print(json.dumps({"success": False, "error": f"Unknown command: {cmd}"}))
            sys.exit(1)
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}))
        sys.exit(1)
