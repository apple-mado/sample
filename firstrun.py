import base64
import pathlib

here = pathlib.Path(__file__).parent
src = here / "app.db.b64"
dst = here / "app.db"
dst.write_bytes(base64.b64decode(src.read_text().strip()))
print("app.db restored:", dst.stat().st_size, "bytes")
