import modal

app = modal.App("pdf-flow")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .workdir("/root")
    .pip_install_from_requirements("requirements.txt")
    .add_local_file("main.py", remote_path="/root/main.py")
    .add_local_dir("Frontend", remote_path="/root/Frontend")
)


@app.function(image=image, timeout=300)
@modal.asgi_app()
def fastapi_app():
    from fastapi.middleware.cors import CORSMiddleware

    from main import app as api

    api.add_middleware(
        CORSMiddleware,
        allow_origins=[],
        allow_origin_regex=r"https://[a-zA-Z0-9-]+\.vercel\.app",
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

    return api
