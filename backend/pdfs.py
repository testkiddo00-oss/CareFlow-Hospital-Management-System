from io import BytesIO
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

BLUE = colors.HexColor("#2563eb")
NAVY = colors.HexColor("#0f172a")
MUTED = colors.HexColor("#64748b")
LINE = colors.HexColor("#e2e8f0")

S = {
    "brand": ParagraphStyle("brand", fontName="Helvetica-Bold", fontSize=20, textColor=BLUE, leading=24),
    "small": ParagraphStyle("small", fontName="Helvetica", fontSize=8.5, textColor=MUTED, leading=11),
    "label": ParagraphStyle("label", fontName="Helvetica-Bold", fontSize=8, textColor=MUTED, leading=10),
    "val": ParagraphStyle("val", fontName="Helvetica", fontSize=10, textColor=NAVY, leading=13),
    "h": ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=12, textColor=NAVY, leading=15, spaceBefore=6, spaceAfter=4),
    "cell": ParagraphStyle("cell", fontName="Helvetica", fontSize=9, textColor=NAVY, leading=12),
    "th": ParagraphStyle("th", fontName="Helvetica-Bold", fontSize=8.5, textColor=colors.white, leading=11),
    "rx": ParagraphStyle("rx", fontName="Helvetica-Bold", fontSize=26, textColor=BLUE, leading=28),
}


def _p(text, style="val"):
    from xml.sax.saxutils import escape
    return Paragraph(escape(str(text or "—")).replace("\n", "<br/>"), S[style])


def _footer(canvas, doc, hospital):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.line(18 * mm, 18 * mm, A4[0] - 18 * mm, 18 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 13 * mm, f"{hospital['hospital_name']} · Emergency {hospital['emergency_phone']} · Generated electronically by CareFlow")
    canvas.drawRightString(A4[0] - 18 * mm, 13 * mm, f"Page {doc.page}")
    canvas.restoreState()


def prescription_pdf(rx: dict, patient: dict, doctor: dict, dept_name: str, hospital: dict) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=24 * mm,
                            title=f"Prescription {rx['code']}", author=hospital["hospital_name"])
    W = A4[0] - 36 * mm
    head = Table([[
        [Paragraph('<font color="#2563eb">+</font> Care<font color="#2563eb">Flow</font>', ParagraphStyle("b", parent=S["brand"], textColor=NAVY)),
         _p(hospital["hospital_name"], "small"), _p(hospital["address"], "small"), _p(f"Phone {hospital['phone']} · {hospital['email']}", "small")],
        [_p("PRESCRIPTION", "label"), _p(rx["code"], "h"), _p(f"Date: {rx.get('date', '')}", "small")],
    ]], colWidths=[W * 0.65, W * 0.35])
    head.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                              ("LINEBELOW", (0, 0), (-1, 0), 2, BLUE), ("BOTTOMPADDING", (0, 0), (-1, 0), 8)]))

    ec = patient.get("emergency_contact") or {}
    info = Table([
        [_p("PATIENT", "label"), _p("DOCTOR", "label")],
        [_p(patient.get("name")), _p(doctor.get("name"))],
        [_p(f"Phone: {patient.get('phone') or '—'} · Gender: {patient.get('gender') or '—'} · DOB: {patient.get('dob') or '—'}", "small"),
         _p(f"{doctor.get('specialization') or ''} · {dept_name or ''}", "small")],
        [_p(f"Blood group: {patient.get('blood_group') or '—'} · Allergies: {patient.get('allergies') or 'None recorded'}", "small"),
         _p(doctor.get("qualifications") or "", "small")],
        [_p(f"Emergency contact: {ec.get('name') or '—'} {ec.get('phone') or ''}", "small"), _p("", "small")],
    ], colWidths=[W / 2, W / 2])
    info.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f0f5ff")), ("BOX", (0, 0), (-1, -1), 0.5, LINE),
                              ("LEFTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, 0), 8), ("BOTTOMPADDING", (0, -1), (-1, -1), 8)]))

    rows = [[_p(h, "th") for h in ("#", "Medicine", "Dosage", "Frequency", "Duration", "Instructions")]]
    for i, m in enumerate(rx.get("medicines", []), 1):
        rows.append([_p(i, "cell"), _p(m.get("name"), "cell"), _p(m.get("dosage"), "cell"), _p(m.get("frequency"), "cell"),
                     _p(m.get("duration"), "cell"), _p(m.get("instructions") or "—", "cell")])
    meds = Table(rows, colWidths=[W * 0.05, W * 0.25, W * 0.13, W * 0.17, W * 0.13, W * 0.27], repeatRows=1)
    meds.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), BLUE), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                              ("GRID", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                              ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))

    sign = Table([["", _p("_______________________", "val")], ["", _p(doctor.get("name"), "val")], ["", _p(f"{doctor.get('specialization') or ''}", "small")]],
                 colWidths=[W * 0.6, W * 0.4])
    sign.setStyle(TableStyle([("ALIGN", (1, 0), (1, -1), "CENTER")]))

    story = [head, Spacer(1, 10), info, Spacer(1, 12), _p("Rx", "rx"), Spacer(1, 6), _p("Diagnosis", "label"), _p(rx.get("diagnosis")), Spacer(1, 8), meds]
    if rx.get("notes"):
        story += [Spacer(1, 10), _p("Advice / notes", "label"), _p(rx["notes"])]
    story += [Spacer(1, 36), sign, Spacer(1, 14),
              _p("This prescription is valid only when issued through CareFlow by the named doctor. Do not change doses without consulting your doctor. "
                 f"In an emergency call {hospital['emergency_phone']} or 112.", "small")]
    doc.build(story, onFirstPage=lambda c, d: _footer(c, d, hospital), onLaterPages=lambda c, d: _footer(c, d, hospital))
    return buf.getvalue()
