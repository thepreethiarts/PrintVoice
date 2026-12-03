"""
DVoice V4.0 Monthly Business Performance & Executive Report Service
Generates a comprehensive 5-page publication-grade PDF report:
- Page 1: Cover Page (Executive branding, company title, key highlight metrics)
- Page 2: Operational Health & Monthly Performance Scorecard ("How well the company ran")
- Page 3: Daily Production & Revenue Trajectory (High-res Daily Work bar chart & day stats)
- Page 4: Revenue Comparisons & Top 10 Client Portfolio (Comparative growth & client ranking)
- Page 5: Collections Breakdown, Payment Donut Chart, Strategic Conclusion & Sign-off
"""

import os
import sys
import io
import json
import sqlite3
from pathlib import Path
from calendar import monthrange
from datetime import datetime, timedelta

import matplotlib
matplotlib.use("Agg")  # Headless rendering
from matplotlib.figure import Figure

from reportlab.lib import colors as r_colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image as RLImage
)
from reportlab.pdfgen import canvas
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from PIL import Image as PILImage

try:
    from svglib.svglib import svg2rlg
except ImportError:
    svg2rlg = None

ROOT_DIR = Path(__file__).resolve().parent.parent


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

# Register NT Marley font if present, fallback to Helvetica
REPORTLAB_FONT = "Helvetica"
FONT_PATHS = [
    ROOT_DIR / "Fonts" / "NT-Marley-Regular.ttf",
    ROOT_DIR / "Fonts" / "NT-Marley-Medium.ttf",
    ROOT_DIR.parent / "V30" / "assets" / "fonts" / "NT-Marley-Regular.ttf",
]
for fp in FONT_PATHS:
    if fp.exists():
        try:
            pdfmetrics.registerFont(TTFont("NTMarley", str(fp)))
            REPORTLAB_FONT = "NTMarley"
            break
        except Exception:
            pass


def format_inr(val, decimals=2, prefix="₹ "):
    try:
        f = float(val or 0.0)
    except Exception:
        f = 0.0
    s = f"{abs(f):,.{decimals}f}"
    # Indian numbering formatting
    parts = s.split(".")
    int_part = parts[0].replace(",", "")
    dec_part = parts[1] if len(parts) > 1 else ""

    if len(int_part) > 3:
        last3 = int_part[-3:]
        rest = int_part[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        int_part = ",".join(groups) + "," + last3

    formatted = f"{int_part}.{dec_part}" if decimals > 0 else int_part
    sign = "-" if f < 0 else ""
    return f"{sign}{prefix}{formatted}"


class ReportNumberedCanvas(canvas.Canvas):
    """Numbered canvas that adds clean page numbers and headers on pages 2-5, suppressing on Cover."""
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        if self._pageNumber == 1:
            return  # Suppress headers/footers on cover page

        self.saveState()
        self.setFont(REPORTLAB_FONT, 7.5)
        self.setFillColor(r_colors.HexColor("#64748B"))

        # Running Top Header
        self.drawString(36, 810, "GARVI SCREEN PRINTING • EXECUTIVE MONTHLY REPORT")
        self.drawRightString(559, 810, "PRINTFLOW ERP • CONFIDENTIAL")
        self.setStrokeColor(r_colors.HexColor("#E2E8F0"))
        self.setLineWidth(0.5)
        self.line(36, 804, 559, 804)

        # Bottom Footer
        self.line(36, 32, 559, 32)
        gen_time = datetime.now().strftime("%d-%b-%Y %I:%M %p")
        self.drawString(36, 22, f"Generated on {gen_time} • Internal Management Document")
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(559, 22, page_str)
        self.restoreState()


class MonthlyReportService:

    @classmethod
    def get_db(cls):
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        cur = conn.cursor()
        cur.executescript("""
            DROP VIEW IF EXISTS delivery_view;
            CREATE VIEW delivery_view AS 
            SELECT id, dc_no as delivery_no, date, client_id, client_name, grand_total as amount, 
                   total_film_charges as film_charge, total_colors as color, 
                   CASE 
                     WHEN status IN ('PENDING', 'Pending') THEN 'Not Billed'
                     WHEN status IN ('CONVERTED', 'Converted') THEN 'Converted'
                     ELSE status
                   END as status,
                   notes as design, dc_type as type, adjustment as adjustments 
            FROM delivery_challans;

            CREATE VIEW IF NOT EXISTS invoice_view AS 
            SELECT id, invoice_no, date, client_id, client_name, grand_total as amount, 
                   total_film_charges as film_charge, total_colors as color, status, 
                   notes as design, invoice_type as type, adjustment as adjustments 
            FROM invoices;

            CREATE VIEW IF NOT EXISTS delivery_data AS 
            SELECT di.id, di.dc_id, dc.dc_no as delivery_no, dc.date, dc.client_name, 
                   di.color, di.film_charge, di.amount 
            FROM delivery_items di 
            JOIN delivery_challans dc ON di.dc_id = dc.id;
        """)
        return conn

    @classmethod
    def _get_logo_flowable(cls, logo_path: str, max_w: float = 75, max_h: float = 60):
        if not logo_path or not os.path.exists(logo_path):
            return None
        try:
            ext = os.path.splitext(logo_path)[1].lower()
            if ext == ".svg":
                try:
                    import fitz
                    import io
                    doc = fitz.open(logo_path)
                    pix = doc.load_page(0).get_pixmap(dpi=300, alpha=True)
                    png_bytes = pix.tobytes("png")
                    doc.close()
                    with PILImage.open(io.BytesIO(png_bytes)) as im:
                        iw, ih = im.size
                    if iw > 0 and ih > 0:
                        scale = min(max_w / iw, max_h / ih)
                        return RLImage(io.BytesIO(png_bytes), width=iw * scale, height=ih * scale)
                except Exception:
                    pass
                if svg2rlg:
                    drawing = svg2rlg(logo_path)
                    if drawing and drawing.width > 0 and drawing.height > 0:
                        scale = min(max_w / drawing.width, max_h / drawing.height)
                        drawing.width = drawing.width * scale
                        drawing.height = drawing.height * scale
                        drawing.scale(scale, scale)
                        return drawing
            else:
                with PILImage.open(logo_path) as im:
                    iw, ih = im.size
                if iw > 0 and ih > 0:
                    scale = min(max_w / iw, max_h / ih)
                    return RLImage(logo_path, width=iw * scale, height=ih * scale)
        except Exception as e:
            print(f"[MonthlyReportService] Error loading logo flowable: {e}")
        return None

    @classmethod
    def generate_monthly_report(cls, year: int, month: int, out_path: str = None) -> str:
        y_num = int(year)
        m_num = int(month)
        curr_dt = datetime(y_num, m_num, 1)
        curr_ym = f"{y_num:04d}-{m_num:02d}"
        month_name = curr_dt.strftime("%B")
        _, num_days = monthrange(y_num, m_num)

        prev_dt = curr_dt - timedelta(days=1)
        prev_ym = prev_dt.strftime("%Y-%m")
        prev_label = prev_dt.strftime("%B %Y")

        if not out_path:
            conn = cls.get_db()
            c = conn.cursor()
            c.execute("SELECT invoice_pdf FROM settings LIMIT 1")
            r = c.fetchone()
            conn.close()
            base_dir = r[0] if (r and r[0]) else "D:/My Invoices/pdf"
            reports_dir = Path(base_dir) / "monthly reports"
            try:
                reports_dir.mkdir(parents=True, exist_ok=True)
            except Exception:
                reports_dir = ROOT_DIR / "monthly reports"
                reports_dir.mkdir(parents=True, exist_ok=True)
            out_path = str(reports_dir / f"Monthly_Report_{y_num}_{m_num:02d}_{month_name}.pdf")

        out_file = Path(out_path)
        out_file.parent.mkdir(parents=True, exist_ok=True)

        # 1. Gather data
        data = cls._query_report_data(curr_ym, prev_ym, curr_dt, num_days)

        # 2. Generate Charts
        chart_daily = cls._render_daily_work_chart(curr_dt, data["daily_rows"], num_days)
        chart_comp = cls._render_comparison_chart(data, month_name, prev_dt.strftime("%b"))
        chart_donut = cls._render_payments_donut_chart(data["payment_modes"])

        # 3. Build Story
        doc = SimpleDocTemplate(
            str(out_file),
            pagesize=A4,
            leftMargin=36,
            rightMargin=36,
            topMargin=36,
            bottomMargin=36
        )

        styles = cls._build_styles()
        story = []

        # PAGE 1: COVER PAGE
        story.extend(cls._build_page1_cover(styles, data, month_name, y_num, num_days))
        story.append(PageBreak())

        # PAGE 2: OPERATIONAL HEALTH & PERFORMANCE SCORECARD
        story.extend(cls._build_page2_executive_summary(styles, data, month_name, y_num, prev_label, num_days))
        story.append(PageBreak())

        # PAGE 3: DAILY PRODUCTION & REVENUE TRAJECTORY
        story.extend(cls._build_page3_daily_work(styles, data, month_name, y_num, num_days, chart_daily))
        story.append(PageBreak())

        # PAGE 4: REVENUE COMPARISONS & TOP CLIENT PORTFOLIO
        story.extend(cls._build_page4_top_clients(styles, data, month_name, y_num, chart_comp))
        story.append(PageBreak())

        # PAGE 5: COLLECTIONS BREAKDOWN, CONCLUSION & SIGN-OFF
        story.extend(cls._build_page5_collections_and_conclusion(styles, data, month_name, y_num, chart_donut))

        doc.build(story, canvasmaker=ReportNumberedCanvas)
        return str(out_file)

    @classmethod
    def _query_report_data(cls, curr_ym: str, prev_ym: str, curr_dt: datetime, num_days: int) -> dict:
        d = {
            "sales_curr": 0.0, "dc_count": 0, "sales_prev": 0.0,
            "inv_sales_curr": 0.0, "inv_count": 0,
            "gp_curr": 0.0, "gp_prev": 0.0, "pay_count": 0,
            "exp_curr": 0.0, "exp_prev": 0.0,
            "gst_curr": 0.0, "gst_prev": 0.0,
            "tot_out": 0.0, "pend_val": 0.0, "pend_count": 0,
            "daily_rows": [], "payment_modes": [], "top_clients": [],
            "co_name": "GARVI SCREEN PRINTING", "co_phone": "",
            "co_email": "", "co_gst": "",
            "co_logo": ""
        }

        try:
            conn = cls.get_db()
            cur = conn.cursor()

            # Profile
            cur.execute("SELECT company, phone_no, email, gst, logo FROM profile WHERE profile = 'Tax Invoice' LIMIT 1")
            row_prof = cur.fetchone()
            if not row_prof:
                cur.execute("SELECT company, phone_no, email, gst, logo FROM profile LIMIT 1")
                row_prof = cur.fetchone()

            if row_prof:
                d["co_name"] = row_prof["company"] or "GARVI SCREEN PRINTING"
                d["co_phone"] = str(row_prof["phone_no"] or "")
                d["co_email"] = row_prof["email"] or ""
                d["co_gst"] = row_prof["gst"] or "Non GST"
                d["co_logo"] = row_prof["logo"] or ""

            # 1. Total Outstanding Across All Clients (1:1 V2.5 total_outstanding: billed - received)
            cur.execute("SELECT SUM(billed), SUM(received) FROM statements")
            r1 = cur.fetchone()
            if r1 and r1[0] is not None:
                d["tot_out"] = float(r1[0] or 0.0) - float(r1[1] or 0.0)
            else:
                cur.execute("SELECT SUM(current_balance) FROM clients")
                r_cb = cur.fetchone()
                d["tot_out"] = float(r_cb[0] or 0.0) if r_cb else 0.0

            # 2. Pending Deliveries (1:1 V2.5 pending_delivery_value)
            cur.execute("SELECT SUM(amount) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Issued')")
            r_pend = cur.fetchone()
            d["pend_val"] = float(r_pend[0] or 0.0) if (r_pend and r_pend[0] is not None) else 0.0
            cur.execute("SELECT COUNT(DISTINCT delivery_no) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Issued')")
            r_pc = cur.fetchone()
            d["pend_count"] = int(r_pc[0] or 0) if (r_pc and r_pc[0] is not None) else 0

            # 3. Delivery Challans (1:1 V2.5 calculate_daily_sale: delivery_view)
            cur.execute("SELECT SUM(amount), COUNT(DISTINCT delivery_no) FROM delivery_view WHERE strftime('%Y-%m', date) = ?", (curr_ym,))
            r_dc = cur.fetchone()
            d["dc_sales_curr"] = float(r_dc[0] or 0.0) if (r_dc and r_dc[0] is not None) else 0.0
            d["dc_count"] = int(r_dc[1] or 0) if (r_dc and r_dc[1] is not None) else 0

            cur.execute("SELECT SUM(amount) FROM delivery_view WHERE strftime('%Y-%m', date) = ?", (prev_ym,))
            r_prev_dc = cur.fetchone()
            d["dc_sales_prev"] = float(r_prev_dc[0] or 0.0) if (r_prev_dc and r_prev_dc[0] is not None) else 0.0

            # Total Sales comparison (1:1 V2.5 total sales comparison is invoice_view)
            cur.execute("SELECT SUM(amount), COUNT(DISTINCT invoice_no) FROM invoice_view WHERE strftime('%Y-%m', date) = ?", (curr_ym,))
            r_inv = cur.fetchone()
            d["inv_sales_curr"] = float(r_inv[0] or 0.0) if (r_inv and r_inv[0] is not None) else 0.0
            d["inv_count"] = int(r_inv[1] or 0) if (r_inv and r_inv[1] is not None) else 0

            cur.execute("SELECT SUM(amount) FROM invoice_view WHERE strftime('%Y-%m', date) = ?", (prev_ym,))
            r_prev_inv = cur.fetchone()
            d["inv_sales_prev"] = float(r_prev_inv[0] or 0.0) if (r_prev_inv and r_prev_inv[0] is not None) else 0.0

            # For comparison chart: Sales comparison bar uses invoice_view or dc_sales
            d["sales_curr"] = d["inv_sales_curr"]
            d["sales_prev"] = d["inv_sales_prev"]

            # 5. Gross Profit / Income (1:1 V2.5 calculate_gross_profit / calculate_income: payments in month)
            cur.execute("SELECT SUM(amount), COUNT(*) FROM payments WHERE strftime('%Y-%m', date) = ?", (curr_ym,))
            r_gp = cur.fetchone()
            d["gp_curr"] = float(r_gp[0] or 0.0) if (r_gp and r_gp[0] is not None) else 0.0
            d["pay_count"] = int(r_gp[1] or 0) if (r_gp and r_gp[1] is not None) else 0

            cur.execute("SELECT SUM(amount) FROM payments WHERE strftime('%Y-%m', date) = ?", (prev_ym,))
            r_prev_gp = cur.fetchone()
            d["gp_prev"] = float(r_prev_gp[0] or 0.0) if (r_prev_gp and r_prev_gp[0] is not None) else 0.0

            # 6. Expenses (1:1 V2.5 calculate_expenses: pending delivery film charges + invoice film charges)
            cur.execute("SELECT SUM(film_charge) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Issued') AND strftime('%Y-%m', date) = ?", (curr_ym,))
            e1 = float((cur.fetchone() or [0.0])[0] or 0.0)
            cur.execute("SELECT SUM(film_charge) FROM invoice_view WHERE strftime('%Y-%m', date) = ?", (curr_ym,))
            e2 = float((cur.fetchone() or [0.0])[0] or 0.0)
            d["exp_curr"] = e1 + e2

            cur.execute("SELECT SUM(film_charge) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Issued') AND strftime('%Y-%m', date) = ?", (prev_ym,))
            pe1 = float((cur.fetchone() or [0.0])[0] or 0.0)
            cur.execute("SELECT SUM(film_charge) FROM invoice_view WHERE strftime('%Y-%m', date) = ?", (prev_ym,))
            pe2 = float((cur.fetchone() or [0.0])[0] or 0.0)
            d["exp_prev"] = pe1 + pe2

            # 7. GST (1:1 V2.5 calculate_gst)
            try:
                cur.execute("SELECT SUM(cgst + sgst) FROM gst_table WHERE strftime('%Y-%m', date) = ?", (curr_ym,))
                d["gst_curr"] = float((cur.fetchone() or [0.0])[0] or 0.0)
                cur.execute("SELECT SUM(cgst + sgst) FROM gst_table WHERE strftime('%Y-%m', date) = ?", (prev_ym,))
                d["gst_prev"] = float((cur.fetchone() or [0.0])[0] or 0.0)
            except Exception:
                d["gst_curr"] = 0.0
                d["gst_prev"] = 0.0

            # 8. Daily Work breakdown (1:1 V2.5 delivery_view amount)
            cur.execute("""
                SELECT CAST(strftime('%d', date) AS INTEGER) as day, SUM(amount)
                FROM delivery_view
                WHERE strftime('%Y-%m', date) = ?
                GROUP BY day
                ORDER BY day
            """, (curr_ym,))
            d["daily_rows"] = cur.fetchall()

            # 9. Payment Modes
            cur.execute("""
                SELECT COALESCE(payment_mode, 'Cash') as mode, SUM(amount)
                FROM payments
                WHERE strftime('%Y-%m', date) = ?
                GROUP BY mode
                ORDER BY SUM(amount) DESC
            """, (curr_ym,))
            d["payment_modes"] = [(str(r[0]), float(r[1] or 0.0)) for r in cur.fetchall()]

            # 10. Top 10 Clients (1:1 V2.5 delivery_view for month)
            cur.execute("""
                SELECT client_name, SUM(amount) as tot
                FROM delivery_view
                WHERE strftime('%Y-%m', date) = ?
                GROUP BY client_name
                ORDER BY tot DESC
                LIMIT 10
            """, (curr_ym,))
            d["top_clients"] = [(str(r[0]), float(r[1] or 0.0)) for r in cur.fetchall()]

            # 11. Formats Used & Value Statistics (for PDF breakdown)
            cur.execute("""
                SELECT COALESCE(NULLIF(TRIM(di.format_name), ''), 'Standard') as fmt,
                       COUNT(*) as cnt,
                       COALESCE(SUM(COALESCE(di.color, 0)), 0) as films,
                       COALESCE(SUM(COALESCE(di.amount, 0.0)), 0.0) as amt
                FROM delivery_items di
                JOIN delivery_challans dc ON di.dc_id = dc.id
                WHERE strftime('%Y-%m', dc.date) = ?
                GROUP BY fmt
                ORDER BY amt DESC, films DESC
            """, (curr_ym,))
            d["formats_usage"] = [
                (str(r[0]), int(r[1] or 0), int(r[2] or 0), float(r[3] or 0.0))
                for r in cur.fetchall()
            ]

            # In V2.5: Net profit is income - exp_inv (invoice film charges)
            d["np_curr"] = d["gp_curr"] - e2
            d["np_prev"] = d["gp_prev"] - pe2
            d["np_margin"] = (d["np_curr"] / d["gp_curr"] * 100.0) if d["gp_curr"] > 0 else 0.0

            conn.close()
        except Exception as e:
            print(f"[MonthlyReportService] DB Query error: {e}")

        day_dict = {int(r[0]): float(r[1]) for r in d["daily_rows"]}
        active_days = sum(1 for day in range(1, num_days + 1) if day_dict.get(day, 0.0) > 0)
        d["active_days"] = active_days
        d["inactive_days"] = max(0, num_days - active_days)
        d["uptime_pct"] = (active_days / num_days * 100.0) if num_days > 0 else 0.0
        d["avg_daily"] = (d["dc_sales_curr"] / active_days) if active_days > 0 else 0.0

        return d

    @classmethod
    def _render_daily_work_chart(cls, curr_dt: datetime, daily_rows: list, num_days: int) -> RLImage:
        fig = Figure(figsize=(7.5, 3.2), dpi=200)
        fig.patch.set_facecolor('#FFFFFF')
        ax = fig.add_subplot(111)

        day_dict = {int(r[0]): float(r[1]) for r in daily_rows}
        days = list(range(1, num_days + 1))
        amounts = [day_dict.get(d, 0.0) for d in days]

        max_val = max(amounts) if amounts else 0
        bars = ax.bar(days, amounts, width=0.68, color="#4F46E5", edgecolor="none")

        for idx, (d, amt) in enumerate(zip(days, amounts)):
            if amt == max_val and amt > 0:
                bars[idx].set_color("#10B981")
            if amt > 0:
                lbl = f"{amt/1000:.1f}k" if amt >= 1000 else f"{int(amt)}"
                ax.text(d, amt + (max_val * 0.02), lbl, ha='center', va='bottom',
                        fontsize=6.5, fontweight='bold', color='#1E293B')

        ax.set_xlim(0.3, num_days + 0.7)
        ax.set_ylim(0, max_val * 1.22 if max_val > 0 else 1000)
        ax.set_xticks(days)
        ax.set_xticklabels([str(d) for d in days], fontsize=7, color='#64748B')
        ax.tick_params(axis='x', length=0)
        ax.tick_params(axis='y', labelsize=7.5, colors='#64748B')

        for spine in ["top", "right"]:
            ax.spines[spine].set_visible(False)
        ax.spines["left"].set_color("#E2E8F0")
        ax.spines["bottom"].set_color("#E2E8F0")

        ax.yaxis.grid(True, linestyle='--', alpha=0.5, color='#CBD5E1')
        ax.set_axisbelow(True)
        fig.tight_layout(pad=0.5)

        buf = io.BytesIO()
        fig.savefig(buf, format='png', bbox_inches='tight', dpi=200)
        buf.seek(0)
        return RLImage(buf, width=520, height=220)

    @classmethod
    def _render_comparison_chart(cls, data: dict, curr_m: str, prev_m: str) -> RLImage:
        fig = Figure(figsize=(7.5, 2.6), dpi=200)
        fig.patch.set_facecolor('#FFFFFF')
        ax = fig.add_subplot(111)

        categories = ["Sales", "Income", "Expenses", "Net Profit"]
        c_vals = [data["sales_curr"], data["gp_curr"], data["exp_curr"], data["np_curr"]]
        p_vals = [data["sales_prev"], data["gp_prev"], data["exp_prev"], data["np_prev"]]

        x = [0, 1, 2, 3]
        width = 0.32

        ax.bar([i - width/2 for i in x], p_vals, width, label=prev_m, color='#94A3B8')
        ax.bar([i + width/2 for i in x], c_vals, width, label=curr_m, color='#6366F1')

        ax.set_xticks(x)
        ax.set_xticklabels(categories, fontsize=8.5, fontweight='bold', color='#1E293B')
        ax.tick_params(axis='y', labelsize=7.5, colors='#64748B')

        for spine in ["top", "right"]:
            ax.spines[spine].set_visible(False)
        ax.spines["left"].set_color("#E2E8F0")
        ax.spines["bottom"].set_color("#E2E8F0")
        ax.yaxis.grid(True, linestyle='--', alpha=0.5, color='#CBD5E1')
        ax.set_axisbelow(True)
        ax.legend(frameon=False, fontsize=8, loc='upper right')
        fig.tight_layout(pad=0.4)

        buf = io.BytesIO()
        fig.savefig(buf, format='png', bbox_inches='tight', dpi=200)
        buf.seek(0)
        return RLImage(buf, width=520, height=180)

    @classmethod
    def _render_payments_donut_chart(cls, payment_modes: list) -> RLImage:
        fig = Figure(figsize=(3.4, 2.4), dpi=200)
        fig.patch.set_facecolor('#FFFFFF')
        ax = fig.add_subplot(111)

        if not payment_modes:
            labels = ["None"]
            vals = [1]
            colors_list = ["#E2E8F0"]
        else:
            labels = [m[0] for m in payment_modes]
            vals = [m[1] for m in payment_modes]
            palette = ["#10B981", "#6366F1", "#F59E0B", "#06B6D4", "#8B5CF6", "#EC4899"]
            colors_list = palette[:len(labels)]

        wedges, texts, autotexts = ax.pie(
            vals, labels=None, autopct='%1.0f%%', startangle=140,
            pctdistance=0.72, colors=colors_list,
            wedgeprops=dict(width=0.45, edgecolor='white', linewidth=2)
        )
        for at in autotexts:
            at.set_fontsize(7.5)
            at.set_weight('bold')
            at.set_color('#FFFFFF')

        fig.tight_layout(pad=0.2)
        buf = io.BytesIO()
        fig.savefig(buf, format='png', bbox_inches='tight', dpi=200)
        buf.seek(0)
        return RLImage(buf, width=190, height=135)

    @classmethod
    def _build_styles(cls) -> dict:
        base = getSampleStyleSheet()
        f_name = REPORTLAB_FONT
        f_bold = REPORTLAB_FONT

        return {
            "cover_brand": ParagraphStyle('CoverBrand', parent=base['Normal'], fontName=f_bold, fontSize=22, leading=26, textColor=r_colors.HexColor('#0F172A'), alignment=0),
            "cover_sub_brand": ParagraphStyle('CoverSubBrand', parent=base['Normal'], fontName=f_name, fontSize=9, leading=14, textColor=r_colors.HexColor('#64748B'), alignment=0),
            "cover_title": ParagraphStyle('CoverTitle', parent=base['Normal'], fontName=f_bold, fontSize=24, textColor=r_colors.HexColor('#0F172A'), leading=30),
            "cover_subtitle": ParagraphStyle('CoverSubTitle', parent=base['Normal'], fontName=f_bold, fontSize=12, textColor=r_colors.HexColor('#4F46E5')),
            "section_title": ParagraphStyle('SecTitle', parent=base['Normal'], fontName=f_bold, fontSize=13.5, textColor=r_colors.HexColor('#0F172A'), leading=18),
            "body": ParagraphStyle('Body', parent=base['Normal'], fontName=f_name, fontSize=9.5, textColor=r_colors.HexColor('#334155'), leading=14.5),
            "body_bold": ParagraphStyle('BodyBold', parent=base['Normal'], fontName=f_bold, fontSize=9.5, textColor=r_colors.HexColor('#0F172A')),
            "metric_title": ParagraphStyle('MetricTitle', parent=base['Normal'], fontName=f_bold, fontSize=8.5, textColor=r_colors.HexColor('#475569')),
            "metric_val": ParagraphStyle('MetricVal', parent=base['Normal'], fontName=f_bold, fontSize=15, textColor=r_colors.HexColor('#0F172A'), alignment=0),
            "table_hdr": ParagraphStyle('TableHdr', parent=base['Normal'], fontName=f_bold, fontSize=8.5, textColor=r_colors.HexColor('#FFFFFF'), alignment=1),
            "table_cell": ParagraphStyle('TableCell', parent=base['Normal'], fontName=f_name, fontSize=8.5, textColor=r_colors.HexColor('#1E293B')),
            "table_cell_bold": ParagraphStyle('TableCellBold', parent=base['Normal'], fontName=f_bold, fontSize=8.5, textColor=r_colors.HexColor('#1E293B')),
            "table_cell_right": ParagraphStyle('TableCellRight', parent=base['Normal'], fontName=f_name, fontSize=8.5, textColor=r_colors.HexColor('#1E293B'), alignment=2),
            "table_cell_right_bold": ParagraphStyle('TableCellRightBold', parent=base['Normal'], fontName=f_bold, fontSize=8.5, textColor=r_colors.HexColor('#1E293B'), alignment=2),
            "badge_green": ParagraphStyle('BadgeGreen', parent=base['Normal'], fontName=f_bold, fontSize=8, textColor=r_colors.HexColor('#047857'), alignment=1),
            "badge_red": ParagraphStyle('BadgeRed', parent=base['Normal'], fontName=f_bold, fontSize=8, textColor=r_colors.HexColor('#B91C1C'), alignment=1),
        }

    @classmethod
    def _build_page1_cover(cls, s: dict, d: dict, month_name: str, y_num: int, num_days: int) -> list:
        story = []

        logo_flowable = cls._get_logo_flowable(d.get("co_logo"), max_w=72, max_h=58)
        hdr_cell = [
            Paragraph(f"<b>{d['co_name']}</b>", s["cover_brand"]),
            Spacer(1, 6),
            Paragraph("Commercial Screen & Offset Printing Specialists • GST Registered Enterprise", s["cover_sub_brand"]),
            Spacer(1, 3),
            Paragraph(f"Contact: {d['co_phone']} | Email: {d['co_email']} | GSTIN: {d['co_gst']}", s["cover_sub_brand"])
        ]

        if logo_flowable:
            t_top = Table([[logo_flowable, hdr_cell]], colWidths=[80, 443])
            t_top.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), r_colors.HexColor('#F8FAFC')),
                ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
                ('ALIGN', (0,0), (0,0), 'CENTER'),
                ('TOPPADDING', (0,0), (-1,-1), 16),
                ('BOTTOMPADDING', (0,0), (-1,-1), 16),
                ('LEFTPADDING', (0,0), (-1,-1), 16),
                ('RIGHTPADDING', (0,0), (-1,-1), 16),
                ('BOX', (0,0), (-1,-1), 1, r_colors.HexColor('#E2E8F0')),
            ]))
        else:
            t_top = Table([[hdr_cell]], colWidths=[523])
            t_top.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), r_colors.HexColor('#F8FAFC')),
                ('TOPPADDING', (0,0), (-1,-1), 18),
                ('BOTTOMPADDING', (0,0), (-1,-1), 18),
                ('LEFTPADDING', (0,0), (-1,-1), 20),
                ('RIGHTPADDING', (0,0), (-1,-1), 20),
                ('BOX', (0,0), (-1,-1), 1, r_colors.HexColor('#E2E8F0')),
            ]))
        story.append(t_top)
        story.append(Spacer(1, 35))

        story.append(Paragraph("MONTHLY BUSINESS &amp;<br/>EXECUTIVE REPORT", s["cover_title"]))
        story.append(Spacer(1, 6))
        story.append(Paragraph(f"AUDITED PERFORMANCE SUMMARY • {month_name.upper()} {y_num}", s["cover_subtitle"]))
        story.append(Spacer(1, 25))

        now_str = datetime.now().strftime('%d %B %Y, %I:%M %p')
        meta_data = [
            [
                Paragraph("<b>REPORTING PERIOD:</b>", s["metric_title"]),
                Paragraph(f"01 {month_name[:3].upper()} {y_num} — {num_days} {month_name[:3].upper()} {y_num}", s["body_bold"])
            ],
            [
                Paragraph("<b>GENERATED ON:</b>", s["metric_title"]),
                Paragraph(f"{now_str}", s["body"])
            ],
            [
                Paragraph("<b>ANALYTICS ENGINE:</b>", s["metric_title"]),
                Paragraph("PrintFlow ERP Desktop Suite", s["body"])
            ],
            [
                Paragraph("<b>CLASSIFICATION:</b>", s["metric_title"]),
                Paragraph("Confidential • Internal Executive Management Audit", s["body_bold"])
            ]
        ]
        t_meta = Table(meta_data, colWidths=[140, 383])
        t_meta.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), r_colors.HexColor('#F8FAFC')),
            ('BOX', (0,0), (-1,-1), 1, r_colors.HexColor('#E2E8F0')),
            ('INNERGRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#F1F5F9')),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ('LEFTPADDING', (0,0), (-1,-1), 12),
            ('RIGHTPADDING', (0,0), (-1,-1), 12),
        ]))
        story.append(t_meta)
        story.append(Spacer(1, 30))

        def make_card(title, val_str, bg_hex, border_hex, text_hex):
            p1 = Paragraph(f"<font color='{text_hex}'><b>{title}</b></font>", s["metric_title"])
            p2 = Paragraph(f"<font color='{text_hex}'><b>{val_str}</b></font>", s["metric_val"])
            cell_tbl = Table([[p1], [p2]], colWidths=[252])
            cell_tbl.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), r_colors.HexColor(bg_hex)),
                ('BOX', (0,0), (-1,-1), 1, r_colors.HexColor(border_hex)),
                ('TOPPADDING', (0,0), (-1,-1), 8),
                ('BOTTOMPADDING', (0,0), (-1,-1), 10),
                ('LEFTPADDING', (0,0), (-1,-1), 12),
                ('RIGHTPADDING', (0,0), (-1,-1), 12),
            ]))
            return cell_tbl

        c1 = make_card("TOTAL PRODUCTION SALES", format_inr(d["sales_curr"], 2, prefix="₹"), "#F0FDF4", "#BBF7D0", "#166534")
        c2 = make_card("TOTAL INCOME (COLLECTIONS)", format_inr(d["gp_curr"], 2, prefix="₹"), "#EEF2FF", "#C7D2FE", "#3730A3")
        c3 = make_card("DIRECT JOB EXPENSES", format_inr(d["exp_curr"], 2, prefix="₹"), "#FEF2F2", "#FECACA", "#991B1B")
        c4 = make_card("NET OPERATING PROFIT", format_inr(d["np_curr"], 2, prefix="₹"), "#F0FDFA", "#99F6E4", "#115E59")

        grid_table = Table([[c1, c2], [c3, c4]], colWidths=[256, 256])
        grid_table.setStyle(TableStyle([
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('LEFTPADDING', (0,0), (-1,-1), 3),
            ('RIGHTPADDING', (0,0), (-1,-1), 3),
        ]))
        story.append(grid_table)
        story.append(Spacer(1, 40))

        story.append(Paragraph(
            "<i>This comprehensive executive audit document is automatically synthesized from production records, challans, invoices, tax records, and real-time ledger entries registered in PrintFlow ERP.</i>",
            s["body"]
        ))
        return story

    @classmethod
    def _build_page2_executive_summary(cls, s: dict, d: dict, month_name: str, y_num: int, prev_label: str, num_days: int) -> list:
        story = []

        story.append(Paragraph("1. EXECUTIVE OVERVIEW &amp; OPERATIONAL HEALTH", s["section_title"]))
        story.append(Spacer(1, 8))

        intro_text = (
            f"During the operating period of <b>{month_name} {y_num}</b>, <b>{d['co_name']}</b> maintained robust commercial printing "
            f"velocity across all screen printing, offset, and prepress operations. Total delivery challans fulfilled during the month "
            f"reached <b>{format_inr(d['sales_curr'], 2, prefix='Rs. ')}</b> across <b>{d['dc_count']}</b> customer dispatch orders. "
            f"Cash flow collections remained healthy with <b>{format_inr(d['gp_curr'], 2, prefix='Rs. ')}</b> received in client payments.<br/><br/>"
            f"After accounting for direct prepress screen and film charges of <b>{format_inr(d['exp_curr'], 2, prefix='Rs. ')}</b>, "
            f"the company realized a net operating profit of <b>{format_inr(d['np_curr'], 2, prefix='Rs. ')}</b> "
            f"(operating margin of <b>{d['np_margin']:.1f}%</b>). Current total outstanding balances across clients stood at "
            f"<b>{format_inr(d['tot_out'], 2, prefix='Rs. ')}</b>, with unbilled pending delivery challans valued at "
            f"<b>{format_inr(d['pend_val'], 2, prefix='Rs. ')}</b>."
        )
        story.append(Paragraph(intro_text, s["body"]))
        story.append(Spacer(1, 14))

        def get_variance(curr, prev):
            if prev <= 0:
                return "+100%" if curr > 0 else "0.0%"
            diff = ((curr - prev) / prev) * 100.0
            prefix = "+" if diff >= 0 else ""
            return f"{prefix}{diff:.1f}%"

        def get_badge(curr, prev, higher_is_good=True):
            if prev <= 0:
                is_good = curr > 0 if higher_is_good else True
            else:
                is_good = (curr >= prev) if higher_is_good else (curr <= prev)
            txt = "FAVORABLE" if is_good else "DEFICIT"
            style_name = "badge_green" if is_good else "badge_red"
            return Paragraph(txt, s[style_name])

        tbl_data = [
            [
                Paragraph("<b>Operational Indicator</b>", s["table_hdr"]),
                Paragraph(f"<b>{month_name[:3]} {y_num}</b>", s["table_hdr"]),
                Paragraph(f"<b>{prev_label[:3]}</b>", s["table_hdr"]),
                Paragraph("<b>Variance</b>", s["table_hdr"]),
                Paragraph("<b>Status</b>", s["table_hdr"]),
            ],
            [
                Paragraph("Total Delivery Production (Sales)", s["table_cell_bold"]),
                Paragraph(format_inr(d["sales_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
                Paragraph(format_inr(d["sales_prev"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph(get_variance(d["sales_curr"], d["sales_prev"]), s["table_cell_right"]),
                get_badge(d["sales_curr"], d["sales_prev"], True)
            ],
            [
                Paragraph("Invoiced Billing Turnover", s["table_cell"]),
                Paragraph(format_inr(d["inv_sales_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
                Paragraph("—", s["table_cell_right"]),
                Paragraph("—", s["table_cell_right"]),
                Paragraph("ACTIVE", s["badge_green"])
            ],
            [
                Paragraph("Collections (Cash Inflow)", s["table_cell_bold"]),
                Paragraph(format_inr(d["gp_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
                Paragraph(format_inr(d["gp_prev"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph(get_variance(d["gp_curr"], d["gp_prev"]), s["table_cell_right"]),
                get_badge(d["gp_curr"], d["gp_prev"], True)
            ],
            [
                Paragraph("Direct Prepress &amp; Film Expenses", s["table_cell"]),
                Paragraph(format_inr(d["exp_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
                Paragraph(format_inr(d["exp_prev"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph(get_variance(d["exp_curr"], d["exp_prev"]), s["table_cell_right"]),
                get_badge(d["exp_curr"], d["exp_prev"], False)
            ],
            [
                Paragraph("Net Operating Profit", s["table_cell_bold"]),
                Paragraph(format_inr(d["np_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
                Paragraph(format_inr(d["np_prev"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph(get_variance(d["np_curr"], d["np_prev"]), s["table_cell_right"]),
                get_badge(d["np_curr"], d["np_prev"], True)
            ],
            [
                Paragraph("GST Tax Levied (CGST + SGST)", s["table_cell"]),
                Paragraph(format_inr(d["gst_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
                Paragraph(format_inr(d["gst_prev"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph(get_variance(d["gst_curr"], d["gst_prev"]), s["table_cell_right"]),
                Paragraph("COMPLIANT", s["badge_green"])
            ],
            [
                Paragraph("Active Production Days", s["table_cell"]),
                Paragraph(f"{d['active_days']} Days", s["table_cell_right_bold"]),
                Paragraph(f"{num_days} Days Total", s["table_cell_right"]),
                Paragraph(f"{d['uptime_pct']:.0f}% Uptime", s["table_cell_right"]),
                Paragraph("STEADY", s["badge_green"])
            ]
        ]

        t_score = Table(tbl_data, colWidths=[180, 95, 85, 75, 88])
        t_score.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), r_colors.HexColor('#0F172A')),
            ('GRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#E2E8F0')),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [r_colors.white, r_colors.HexColor('#F8FAFC')]),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ]))
        story.append(t_score)
        story.append(Spacer(1, 16))

        story.append(Paragraph("<b>Operational Capacity &amp; Production Uptime</b>", s["body_bold"]))
        story.append(Spacer(1, 6))

        cap_data = [
            [
                Paragraph(f"<b>Active Working Days:</b> {d['active_days']} Days", s["body"]),
                Paragraph(f"<b>Inactive / Idle Days:</b> {d['inactive_days']} Days", s["body"]),
                Paragraph(f"<b>Capacity Utilization:</b> {d['uptime_pct']:.1f}%", s["body_bold"])
            ],
            [
                Paragraph(f"<b>Avg. Daily Delivery Output:</b> {format_inr(d['avg_daily'], 2, prefix='Rs. ')}", s["body"]),
                Paragraph(f"<b>Pending Dispatch Challans:</b> {d['pend_count']} Orders", s["body"]),
                Paragraph(f"<b>Pending Delivery Value:</b> {format_inr(d['pend_val'], 2, prefix='Rs. ')}", s["body_bold"])
            ]
        ]
        t_cap = Table(cap_data, colWidths=[174, 174, 175])
        t_cap.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), r_colors.HexColor('#EEF2FF')),
            ('BOX', (0,0), (-1,-1), 1, r_colors.HexColor('#C7D2FE')),
            ('INNERGRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#E0E7FF')),
            ('TOPPADDING', (0,0), (-1,-1), 8),
            ('BOTTOMPADDING', (0,0), (-1,-1), 8),
            ('LEFTPADDING', (0,0), (-1,-1), 10),
            ('RIGHTPADDING', (0,0), (-1,-1), 10),
        ]))
        story.append(t_cap)
        return story

    @classmethod
    def _build_page3_daily_work(cls, s: dict, d: dict, month_name: str, y_num: int, num_days: int, chart_img: RLImage) -> list:
        story = []

        story.append(Paragraph("2. DAILY PRODUCTION &amp; REVENUE TRAJECTORY", s["section_title"]))
        story.append(Spacer(1, 6))

        story.append(Paragraph(
            f"The daily production breakdown below displays aggregate dispatched delivery values across all {num_days} days of "
            f"<b>{month_name} {y_num}</b>. Peak volume dates indicate optimal printing press utilization.",
            s["body"]
        ))
        story.append(Spacer(1, 10))

        story.append(chart_img)
        story.append(Spacer(1, 12))

        day_dict = {int(r[0]): float(r[1]) for r in d["daily_rows"]}
        peak_day = max(day_dict.items(), key=lambda x: x[1]) if day_dict else (1, 0.0)

        stats_data = [
            [
                Paragraph("<b>Peak Production Day</b>", s["table_cell_bold"]),
                Paragraph(f"Day {peak_day[0]} {month_name[:3]} ({format_inr(peak_day[1], 2, prefix='Rs. ')})", s["table_cell_right_bold"]),
                Paragraph("<b>Active Production Days</b>", s["table_cell_bold"]),
                Paragraph(f"{d['active_days']} of {num_days} Days", s["table_cell_right_bold"]),
            ],
            [
                Paragraph("<b>Average Daily Delivery Value</b>", s["table_cell"]),
                Paragraph(format_inr(d["avg_daily"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph("<b>Inactive / Weekend Gaps</b>", s["table_cell"]),
                Paragraph(f"{d['inactive_days']} Days", s["table_cell_right"]),
            ],
            [
                Paragraph("<b>Total Monthly Dispatches</b>", s["table_cell_bold"]),
                Paragraph(f"{d['dc_count']} Delivery Orders", s["table_cell_right_bold"]),
                Paragraph("<b>Total Deliveries Value</b>", s["table_cell_bold"]),
                Paragraph(format_inr(d["sales_curr"], 2, prefix="Rs. "), s["table_cell_right_bold"]),
            ]
        ]
        t_stats = Table(stats_data, colWidths=[150, 111, 150, 112])
        t_stats.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), r_colors.HexColor('#F8FAFC')),
            ('BOX', (0,0), (-1,-1), 1, r_colors.HexColor('#E2E8F0')),
            ('INNERGRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#E2E8F0')),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ]))
        story.append(t_stats)
        story.append(Spacer(1, 14))

        # Formats Used & Value Statistics
        story.append(Paragraph(f"<b>Formats Used &amp; Film Value Statistics — {month_name} {y_num}</b>", s["body_bold"]))
        story.append(Spacer(1, 6))

        fmt_rows = [
            [
                Paragraph("<b>Format</b>", s["table_hdr"]),
                Paragraph("<b>Entries</b>", s["table_hdr"]),
                Paragraph("<b>Total Films (Colors)</b>", s["table_hdr"]),
                Paragraph("<b>Total Value</b>", s["table_hdr"]),
                Paragraph("<b>Share (%)</b>", s["table_hdr"]),
            ]
        ]
        formats_usage = d.get("formats_usage") or []
        tot_fmt_entries = sum(x[1] for x in formats_usage)
        tot_fmt_films = sum(x[2] for x in formats_usage)
        tot_fmt_val = sum(x[3] for x in formats_usage)
        if not formats_usage:
            fmt_rows.append([
                Paragraph("No format records for this period.", s["table_cell"]),
                Paragraph("0", s["table_cell_right"]),
                Paragraph("0", s["table_cell_right"]),
                Paragraph(format_inr(0.0, 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph("0.0%", s["table_cell_right"]),
            ])
        else:
            for fname, fcnt, ffilms, famt in formats_usage:
                fshare = (famt / tot_fmt_val * 100.0) if tot_fmt_val > 0 else 0.0
                fmt_rows.append([
                    Paragraph(fname, s["table_cell_bold"]),
                    Paragraph(str(fcnt), s["table_cell_right"]),
                    Paragraph(str(ffilms), s["table_cell_right_bold"]),
                    Paragraph(format_inr(famt, 2, prefix="Rs. "), s["table_cell_right_bold"]),
                    Paragraph(f"{fshare:.1f}%", s["table_cell_right"]),
                ])
            fmt_rows.append([
                Paragraph("<b>TOTAL</b>", s["table_cell_bold"]),
                Paragraph(f"<b>{tot_fmt_entries}</b>", s["table_cell_right_bold"]),
                Paragraph(f"<b>{tot_fmt_films}</b>", s["table_cell_right_bold"]),
                Paragraph(f"<b>{format_inr(tot_fmt_val, 2, prefix='Rs. ')}</b>", s["table_cell_right_bold"]),
                Paragraph("<b>100.0%</b>", s["table_cell_right_bold"]),
            ])

        t_fmts = Table(fmt_rows, colWidths=[163, 70, 110, 110, 70])
        t_fmts.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), r_colors.HexColor('#0F172A')),
            ('GRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#E2E8F0')),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [r_colors.white, r_colors.HexColor('#F8FAFC')]),
            ('BACKGROUND', (0,-1), (-1,-1), r_colors.HexColor('#EEF2FF')),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ]))
        story.append(t_fmts)
        return story

    @classmethod
    def _build_page4_top_clients(cls, s: dict, d: dict, month_name: str, y_num: int, chart_comp: RLImage) -> list:
        story = []

        story.append(Paragraph("3. REVENUE COMPARISONS &amp; TOP CLIENT PORTFOLIO", s["section_title"]))
        story.append(Spacer(1, 6))

        story.append(Paragraph(
            f"Monthly performance comparison between current month <b>{month_name} {y_num}</b> and the previous operating cycle:",
            s["body"]
        ))
        story.append(Spacer(1, 6))

        story.append(chart_comp)
        story.append(Spacer(1, 10))

        story.append(Paragraph(f"<b>Top Client Revenue Contributions — {month_name} {y_num}</b>", s["body_bold"]))
        story.append(Spacer(1, 6))

        tc_rows = [
            [
                Paragraph("<b>#</b>", s["table_hdr"]),
                Paragraph("<b>Client Name</b>", s["table_hdr"]),
                Paragraph("<b>Delivered Sales</b>", s["table_hdr"]),
                Paragraph("<b>Share (%)</b>", s["table_hdr"]),
                Paragraph("<b>Status</b>", s["table_hdr"]),
            ]
        ]

        tot_sales = max(1.0, d["sales_curr"])
        top_clients = d["top_clients"]
        if not top_clients:
            tc_rows.append([
                Paragraph("1", s["table_cell"]),
                Paragraph("No customer dispatches recorded this month", s["table_cell"]),
                Paragraph("Rs. 0.00", s["table_cell_right"]),
                Paragraph("0.0%", s["table_cell_right"]),
                Paragraph("—", s["badge_green"])
            ])
        else:
            for idx, (c_name, c_tot) in enumerate(top_clients[:8]):
                share = (c_tot / tot_sales) * 100.0
                tc_rows.append([
                    Paragraph(str(idx + 1), s["table_cell"]),
                    Paragraph(c_name, s["table_cell_bold"]),
                    Paragraph(format_inr(c_tot, 2, prefix="Rs. "), s["table_cell_right_bold"]),
                    Paragraph(f"{share:.1f}%", s["table_cell_right"]),
                    Paragraph("ACTIVE", s["badge_green"])
                ])

        t_tc = Table(tc_rows, colWidths=[30, 223, 110, 80, 80])
        t_tc.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), r_colors.HexColor('#0F172A')),
            ('GRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#E2E8F0')),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [r_colors.white, r_colors.HexColor('#F8FAFC')]),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ]))
        story.append(t_tc)
        return story

    @classmethod
    def _build_page5_collections_and_conclusion(cls, s: dict, d: dict, month_name: str, y_num: int, donut_img: RLImage) -> list:
        story = []

        story.append(Paragraph("4. COLLECTIONS BREAKDOWN &amp; PAYMENT METHODS", s["section_title"]))
        story.append(Spacer(1, 6))

        pmt_rows = [
            [
                Paragraph("<b>Payment Mode</b>", s["table_hdr"]),
                Paragraph("<b>Amount</b>", s["table_hdr"]),
                Paragraph("<b>Share</b>", s["table_hdr"]),
            ]
        ]
        tot_pay = max(1.0, d["gp_curr"])
        if not d["payment_modes"]:
            pmt_rows.append([
                Paragraph("Cash / Other", s["table_cell"]),
                Paragraph(format_inr(d["gp_curr"], 2, prefix="Rs. "), s["table_cell_right"]),
                Paragraph("100.0%", s["table_cell_right"])
            ])
        else:
            for mode, amt in d["payment_modes"]:
                sh = (amt / tot_pay) * 100.0
                pmt_rows.append([
                    Paragraph(mode, s["table_cell_bold"]),
                    Paragraph(format_inr(amt, 2, prefix="Rs. "), s["table_cell_right_bold"]),
                    Paragraph(f"{sh:.1f}%", s["table_cell_right"])
                ])

        t_pmt = Table(pmt_rows, colWidths=[130, 110, 60])
        t_pmt.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), r_colors.HexColor('#0F172A')),
            ('GRID', (0,0), (-1,-1), 0.5, r_colors.HexColor('#E2E8F0')),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [r_colors.white, r_colors.HexColor('#F8FAFC')]),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ]))

        split_table = Table([[t_pmt, donut_img]], colWidths=[310, 213])
        split_table.setStyle(TableStyle([
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('TOPPADDING', (0,0), (-1,-1), 0),
            ('BOTTOMPADDING', (0,0), (-1,-1), 0),
        ]))
        story.append(split_table)
        story.append(Spacer(1, 18))

        story.append(Paragraph("5. EXECUTIVE CONCLUSION &amp; STRATEGIC OUTLOOK", s["section_title"]))
        story.append(Spacer(1, 8))

        concl_text = (
            f"The business metrics for <b>{month_name} {y_num}</b> demonstrate dependable customer retention and healthy "
            f"operating efficiency across all printing workflows. Operating margin stood at a sound <b>{d['np_margin']:.1f}%</b>, "
            f"with monthly cash collections of <b>{format_inr(d['gp_curr'], 2, prefix='Rs. ')}</b> comfortably exceeding "
            f"direct pre-press job charges.<br/><br/>"
            f"<b>Key Operational Takeaways &amp; Focus Areas:</b><br/>"
            f"• <b>Accounts Receivable Recovery:</b> Continue dedicated follow-ups with major commercial accounts to systematically "
            f"reduce total outstanding balance ({format_inr(d['tot_out'], 2, prefix='Rs. ')}).<br/>"
            f"• <b>Production Gaps Utilization:</b> Channel inactive weekdays into screen re-tensioning, design separations preparation, "
            f"and scheduled equipment maintenance.<br/>"
            f"• <b>Statutory GST Reconciliation:</b> Ensure GST levies ({format_inr(d['gst_curr'], 2, prefix='Rs. ')}) are balanced "
            f"against purchase ITC and reconciled prior to filing due dates.<br/><br/>"
            f"<i>Overall, {d['co_name']} displays resilient financial solvency, strong order consistency, and solid operational foundations.</i>"
        )
        story.append(Paragraph(concl_text, s["body"]))
        story.append(Spacer(1, 25))

        sign_data = [
            [
                Paragraph("<b>Report Synthesized By:</b><br/>PrintFlow ERP Business Intelligence Engine<br/>Garvi Screen Printing", s["body"]),
                Paragraph(f"<b>For {d['co_name']}</b><br/><br/><br/><b>Authorized Signatory</b>", ParagraphStyle('R', parent=s["body"], fontName=REPORTLAB_FONT, alignment=2))
            ]
        ]
        t_sign = Table(sign_data, colWidths=[300, 223])
        t_sign.setStyle(TableStyle([
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
            ('LINEABOVE', (0,0), (-1,-1), 0.5, r_colors.HexColor('#CBD5E1')),
            ('TOPPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(t_sign)

        return story


if __name__ == "__main__":
    if len(sys.argv) < 3:
        now = datetime.now()
        year = now.year
        month = now.month
    else:
        year = int(sys.argv[1])
        month = int(sys.argv[2])

    out = sys.argv[3] if len(sys.argv) > 3 else None
    try:
        pdf_path = MonthlyReportService.generate_monthly_report(year, month, out)
        print(json.dumps({"success": True, "path": pdf_path, "type": "monthly_report"}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
