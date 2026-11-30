# PDF Flow

PDF Flow is a simple web app for merging, splitting, and organizing PDF files.

## Features

- Merge multiple PDF files into one document
- Reorder PDFs and pages
- Select pages with a range such as `1-5, 8, 10-12`
- Rotate, duplicate, delete, reverse, and preview pages
- Add blank pages
- Sort PDFs alphabetically in quick merge mode
- Undo and redo page edits
- Download the finished PDF

## Requirements

- Python 3.10 or newer

## Run locally

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

Open `http://127.0.0.1:8000` in your browser.

## Limits

- Maximum 25 MB per PDF
- Maximum 100 MB total per upload
- Maximum 300 pages in the finished PDF

## Project structure

```text
main.py              FastAPI server and PDF processing
Frontend/index.html  Main web interface
Frontend/style.css   Layout and styling
Frontend/script.js   Upload, editing, sorting, and download behavior
requirements.txt     Python dependencies
```
