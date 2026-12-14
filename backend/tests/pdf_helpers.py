import io
from typing import List

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


def make_pdf_bytes(page_texts: List[str], title: str = "Test Document") -> bytes:
    """Create a valid multi-page PDF binary in memory using ReportLab."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setTitle(title)
    for page_num, text in enumerate(page_texts, start=1):
        text_obj = c.beginText(72, 720)
        text_obj.textLine(f"Page {page_num}")
        for line in text.splitlines():
            # Wrap long lines safely for ReportLab page bounds
            while len(line) > 85:
                text_obj.textLine(line[:85])
                line = line[85:]
            text_obj.textLine(line)
        c.drawText(text_obj)
        c.showPage()
    c.save()
    return buf.getvalue()
