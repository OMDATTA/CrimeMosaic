"""Local serving entry point for a built workspace."""

from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from api.index import app


@app.get("/workspace")
def workspace():
    return RedirectResponse("/")


app.mount("/", StaticFiles(directory="dist", html=True), name="web")
