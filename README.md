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

## Deploy to Modal

Install and authenticate the Modal CLI:

```bash
pip install modal
modal setup
```

Deploy from the project root:

```bash
modal deploy modal_app.py
```

Modal installs the Python dependencies from `requirements.txt` and hosts the
API. The deployment URL is used as the frontend's API base URL.

## Deploy the frontend to Vercel

Import the repository into Vercel and set **Root Directory** to `Frontend`.
Set the Vercel **Framework Preset** to **Other**; the project deploys only the
static frontend, while the Python API is hosted on Modal.
In **Project Settings → Environment Variables**, add `MODAL_API_URL` for the
Production and Preview environments, using the HTTPS origin printed by
`modal deploy` (for example,
`https://your-workspace--pdf-flow-fastapi-app.modal.run`). Do not include a
path. Then deploy; `Frontend/vercel.json` runs `npm run build` and publishes
`dist`. `.vercelignore` excludes the Python backend from Vercel so it deploys
only the static frontend; deploy the backend separately with Modal.

The Modal app allows browser requests from `*.vercel.app` deployments. If you
use a custom frontend domain, update the CORS origin policy in `modal_app.py`
to include that origin.

## Limits

- Maximum 25 MB per PDF
- Maximum 100 MB total per upload
- Maximum 300 pages in the finished PDF

## Project structure

```text
main.py              FastAPI server and PDF processing
Frontend/index.html  Main web interface
Frontend/api-config.js Local API URL fallback for same-origin serving
Frontend/style.css   Layout and styling
Frontend/script.js   Upload, editing, sorting, and download behavior
requirements.txt     Python dependencies
modal_app.py         Modal deployment entrypoint
Frontend/build.js    Vercel frontend build script
Frontend/package.json Frontend build command
Frontend/vercel.json Vercel build configuration
```

`Frontend/api-config.js` is the same-origin fallback used when serving the
frontend from Modal or locally. The Vercel build writes `dist/api-config.js`
with the `MODAL_API_URL` environment variable.
