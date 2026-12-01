import http from "node:http";
import fs from "node:fs";

const srv = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("node server ok\n");
});
srv.listen(18766, "127.0.0.1", () => {
  fs.writeFileSync("node_probe_result.txt", "listening on 18766\n");
  console.log("listening on 18766");
});
