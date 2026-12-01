import sys
import traceback

lines = []
lines.append("version: " + sys.version)
for name in ("gzip", "io", "json", "mimetypes", "os", "sqlite3"):
    try:
        __import__(name)
        lines.append(name + " ok")
    except Exception:
        lines.append(name + " NG:\n" + traceback.format_exc())
for name in ("datetime", "email.utils", "http.server", "urllib.parse"):
    try:
        __import__(name)
        lines.append(name + " ok")
    except Exception:
        lines.append(name + " NG:\n" + traceback.format_exc())
try:
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
    srv = ThreadingHTTPServer(("127.0.0.1", 18765), SimpleHTTPRequestHandler)
    lines.append("server bind ok")
    srv.server_close()
except Exception:
    lines.append("server bind NG:\n" + traceback.format_exc())
lines.append("DONE")
with open("probe_result.txt", "w") as fh:
    fh.write("\n".join(lines) + "\n")
