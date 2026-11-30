
import io
import json
import re
from pathlib import Path

import pymupdf
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pypdf import PdfReader, PdfWriter

app = FastAPI(title="PDF Flow - Merge, Split & Organize")

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR / "frontend"

MAX_FILE_SIZE = 25 * 1024 * 1024
MAX_TOTAL_SIZE = 100 * 1024 * 1024
MAX_PAGES = 300

app.mount(
    "/static",
    StaticFiles(directory=str(FRONTEND_DIR)),
    name="static"
)


@app.get("/")
def home():
    return FileResponse(FRONTEND_DIR / "index.html")


def load_pdf(data):
    if not data.startswith(b"%PDF-"):
        raise ValueError("Invalid PDF file.")

    reader = PdfReader(io.BytesIO(data), strict=False)

    if reader.is_encrypted:
        raise ValueError("Password-protected PDFs are not supported. Unlock them first.")

    if len(reader.pages) == 0:
        raise ValueError("PDF contains no pages.")

    return reader


@app.post("/inspect")
async def inspect_pdfs(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(400, "Upload at least one PDF.")

    results = []
    total_size = 0
    total_pages = 0

    try:
        for file_index, upload in enumerate(files):
            if not upload.filename.lower().endswith(".pdf"):
                raise HTTPException(400, f"{upload.filename}: Only PDF files are supported.")

            data = await upload.read()
            total_size += len(data)

            if len(data) > MAX_FILE_SIZE:
                raise HTTPException(413, f"{upload.filename}: File exceeds 25 MB.")

            if total_size > MAX_TOTAL_SIZE:
                raise HTTPException(413, "Total upload size exceeds 100 MB.")

            try:
                reader = load_pdf(data)
            except Exception as error:
                raise HTTPException(400, f"{upload.filename}: {error}")

            total_pages += len(reader.pages)

            if total_pages > MAX_PAGES:
                raise HTTPException(400, "Maximum 300 pages allowed.")

            thumbnails = []

            document = pymupdf.open(stream=data, filetype="pdf")

            for page_index, page in enumerate(document):
                pix = page.get_pixmap(
                    matrix=pymupdf.Matrix(0.55, 0.55),
                    alpha=False
                )

                import base64
                encoded = base64.b64encode(pix.tobytes("png")).decode()

                thumbnails.append({
                    "page_index": page_index,
                    "thumbnail": f"data:image/png;base64,{encoded}"
                })

            document.close()

            results.append({
                "file_index": file_index,
                "filename": upload.filename,
                "page_count": len(reader.pages),
                "pages": thumbnails
            })

            await upload.close()

        return {"files": results, "total_pages": total_pages}

    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(500, "Unable to process PDF files.") from error


@app.post("/merge")
async def merge_pdfs(
    files: list[UploadFile] = File(...),
    order: str = Form(...),
    filename: str = Form("merged_document")
):
    readers = []
    writer = PdfWriter()

    try:
        total_size = 0

        for upload in files:
            data = await upload.read()
            total_size += len(data)

            if total_size > MAX_TOTAL_SIZE:
                raise HTTPException(413, "Total upload size exceeds 100 MB.")

            if len(data) > MAX_FILE_SIZE:
                raise HTTPException(413, "A PDF exceeds 25 MB.")

            try:
                readers.append(load_pdf(data))
            except Exception as error:
                raise HTTPException(400, str(error))

        try:
            page_order = json.loads(order)
        except json.JSONDecodeError:
            raise HTTPException(400, "Invalid page order.")

        if not isinstance(page_order, list) or not page_order:
            raise HTTPException(400, "No pages selected.")

        if len(page_order) > MAX_PAGES:
            raise HTTPException(400, "Maximum 300 output pages allowed.")

        for item in page_order:
            if not isinstance(item, dict):
                raise HTTPException(400, "Invalid page entry.")

            if item.get("type") == "blank":
                writer.add_blank_page(width=595.28, height=841.89)
                continue

            try:
                file_index = int(item["file_index"])
                page_index = int(item["page_index"])
                rotation = int(item.get("rotation", 0))
            except (KeyError, ValueError, TypeError):
                raise HTTPException(400, "Invalid page information.")

            if not 0 <= file_index < len(readers):
                raise HTTPException(400, "Invalid PDF reference.")

            if not 0 <= page_index < len(readers[file_index].pages):
                raise HTTPException(400, "Invalid page reference.")

            if rotation not in (0, 90, 180, 270):
                raise HTTPException(400, "Invalid rotation.")

            page = readers[file_index].pages[page_index]

            if rotation:
                page = page.rotate(rotation)

            writer.add_page(page)

        output = io.BytesIO()
        writer.write(output)
        output.seek(0)

        safe_name = Path(filename).name
        safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", safe_name)
        safe_name = safe_name.strip("_")[:80] or "merged_document"

        return StreamingResponse(
            output,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_name}.pdf"'
            }
        )

    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(500, "Unable to merge PDFs.") from error

    finally:
        for upload in files:
            await upload.close()
