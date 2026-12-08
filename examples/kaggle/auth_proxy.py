"""Bearer-token gate in front of a local OpenAI-compatible server (e.g. Ollama).

Standard library only. Forwards /v1/* to the upstream when the request carries
"Authorization: Bearer <AUTH_PROXY_TOKEN>"; everything else gets 401 or 404.
Responses are streamed back chunk by chunk, so SSE streaming works.

    AUTH_PROXY_TOKEN=... python auth_proxy.py --listen 127.0.0.1:8000 --upstream 127.0.0.1:11434
"""

import argparse
import hmac
import http.client
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOP_BY_HOP = {
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te",
    "trailers", "transfer-encoding", "upgrade", "content-length", "host", "authorization",
}
MAX_BODY = 64 * 1024 * 1024


def make_handler(token: bytes, upstream_host: str, upstream_port: int):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def handle(self):
            # A keep-alive client (or the tunnel) dropping an idle connection is
            # normal; don't print a traceback for it.
            try:
                super().handle()
            except (ConnectionResetError, BrokenPipeError):
                pass

        def log_message(self, fmt, *args):
            sys.stdout.write("%s %s\n" % (self.log_date_time_string(), fmt % args))

        def _error(self, status: int, message: str):
            body = json.dumps({"error": {"message": message, "type": "authentication_error" if status == 401 else "invalid_request_error"}}).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            if status == 401:
                self.send_header("WWW-Authenticate", "Bearer")
            self.end_headers()
            self.wfile.write(body)

        def _authorized(self) -> bool:
            header = self.headers.get("Authorization", "")
            if not header.lower().startswith("bearer "):
                return False
            return hmac.compare_digest(header[7:].strip().encode(), token)

        def _forward(self):
            if not self._authorized():
                return self._error(401, "Missing or invalid bearer token")
            if not (self.path == "/v1" or self.path.startswith("/v1/")):
                return self._error(404, "Only /v1/* is served")

            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                return self._error(413, "Request body too large")
            body = self.rfile.read(length) if length else None

            headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP_BY_HOP}
            conn = http.client.HTTPConnection(upstream_host, upstream_port, timeout=900)
            try:
                conn.request(self.command, self.path, body=body, headers=headers)
                resp = conn.getresponse()
            except OSError as exc:
                conn.close()
                return self._error(502, f"Upstream unavailable: {exc}")

            try:
                self.send_response(resp.status, resp.reason)
                for k, v in resp.getheaders():
                    if k.lower() not in HOP_BY_HOP:
                        self.send_header(k, v)
                self.send_header("Transfer-Encoding", "chunked")
                self.end_headers()
                while True:
                    chunk = resp.read1(65536)
                    if not chunk:
                        break
                    self.wfile.write(b"%x\r\n%s\r\n" % (len(chunk), chunk))
                    self.wfile.flush()
                self.wfile.write(b"0\r\n\r\n")
                self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                self.close_connection = True
            finally:
                conn.close()

        do_GET = do_POST = do_PUT = do_DELETE = _forward

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--listen", default="127.0.0.1:8000")
    parser.add_argument("--upstream", default="127.0.0.1:11434")
    args = parser.parse_args()

    token = os.environ.get("AUTH_PROXY_TOKEN", "")
    if len(token) < 16:
        sys.exit("Set AUTH_PROXY_TOKEN to a secret of at least 16 characters.")

    lhost, lport = args.listen.rsplit(":", 1)
    uhost, uport = args.upstream.rsplit(":", 1)
    server = ThreadingHTTPServer((lhost, int(lport)), make_handler(token.encode(), uhost, int(uport)))
    server.daemon_threads = True
    print(f"auth proxy on {args.listen} -> {args.upstream}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
