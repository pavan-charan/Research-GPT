"""Isolated, key-free API for the Playwright suite."""

import sys
import threading
import time

import conftest
import uvicorn


def monitor(server):
    while not server.started:
        time.sleep(0.05)
    print("ready", flush=True)
    sys.stdin.read()
    server.should_exit = True


if __name__ == "__main__":
    server = uvicorn.Server(
        uvicorn.Config("app.main:app", host="127.0.0.1", port=8012, log_level="warning")
    )
    threading.Thread(target=monitor, args=(server,), daemon=True).start()
    try:
        server.run()
    finally:
        conftest.cleanup()
