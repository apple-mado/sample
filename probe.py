import sys
print("start", sys.version)
import gzip
print("gzip ok")
import io
print("io ok")
import json
print("json ok")
import mimetypes
print("mimetypes ok")
import os
print("os ok")
import sqlite3
print("sqlite3 ok")
from datetime import datetime, timezone
print("datetime ok")
from email.utils import parsedate_to_datetime
print("email ok")
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
print("http.server ok")
from urllib.parse import urlparse
print("urllib ok")
srv = ThreadingHTTPServer(("127.0.0.1", 18765), SimpleHTTPRequestHandler)
print("server bind ok")
srv.server_close()
print("ALL OK")
