"""A terminal that is a web page: web/index.html draws the background, the tabs and the terminals (xterm.js, WebGL);
this file opens the window (WebView2) and runs the real programs behind it (ConPTY), one per pane.

  .venv\\Scripts\\pythonw webterm.py [command ...]     default: PowerShell
"""
import glob, json, os, queue, shutil, subprocess, sys, threading, webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))
if sys.stderr is None:  # pythonw has no console: keep errors somewhere
    sys.stdout = sys.stderr = open(os.path.join(HERE, "webterm.log"), "a", encoding="utf-8", buffering=1)

import webview
from winpty import PtyProcess

SHELL = ["powershell", "-NoLogo"]
SETTINGS = os.path.join(HERE, "settings.json")
WEB = os.path.join(HERE, "web")
PICTURES = (".mp4", ".webm", ".jpg", ".jpeg", ".png", ".webp", ".gif")
TYPES = {"intro": ("Video (*.mp4;*.webm)",), "bg": (f"Pictures and videos ({';'.join('*' + p for p in PICTURES)})",)}


class Api:
    """Called from the page as pywebview.api.<name>(). `pane` is the number the page gave a terminal."""

    def __init__(self, command):
        self._command, self._ptys, self._out = command, {}, queue.Queue()

    def load(self):
        try:
            with open(SETTINGS, encoding="utf-8") as f:
                settings = json.load(f)
        except (OSError, ValueError):
            settings = {}
        themes = {}  # one folder each; its pictures and videos (except the intro) are its backgrounds
        for path in sorted(glob.glob(os.path.join(WEB, "themes", "*", "theme.json"))):
            folder = os.path.dirname(path)
            with open(path, encoding="utf-8") as f:
                theme = themes[os.path.basename(folder)] = json.load(f)
            theme["pictures"] = sorted(n for n in os.listdir(folder) if n.lower().endswith(PICTURES)
                                       and n not in ("intro.webm", theme.get("intro", {}).get("extra")))
        return {"settings": settings, "themes": themes}

    def save(self, settings):
        with open(SETTINGS, "w", encoding="utf-8") as f:
            json.dump(settings, f, indent=1, ensure_ascii=False)

    def start(self, pane, cols, rows, folder=None):
        # the first pane runs the command of this window, the others a shell
        command, self._command = self._command, SHELL
        # inherited when started from Windows Terminal, but this window is not Windows Terminal
        env = {k: v for k, v in os.environ.items() if k not in ("WT_SESSION", "WT_PROFILE_ID")}
        env.update(TERM="xterm-256color", COLORTERM="truecolor", WEBTERM="1")
        self._ptys[pane] = PtyProcess.spawn(command, cwd=self._folder(folder), env=env, dimensions=(rows, cols))
        threading.Thread(target=self._pump, args=(pane, self._ptys[pane]), daemon=True).start()

    @staticmethod
    def _folder(folder):
        return folder if folder and os.path.isdir(folder) else os.getcwd()

    def _pump(self, pane, pty):
        try:
            while True:
                self._out.put((pane, pty.read(65536)))
        except (EOFError, OSError):
            self._out.put((pane, None))

    def read(self):
        """Waits for output; returns all there is as [[pane, text], ...]. Text None: the program has ended."""
        got = [list(self._out.get())]
        while len(got) < 100:
            try:
                pane, text = self._out.get_nowait()
            except queue.Empty:
                break
            if got[-1][0] == pane and text is not None and got[-1][1] is not None:
                got[-1][1] += text
            else:
                got.append([pane, text])
        return got

    def write(self, pane, text):
        self._ptys[pane].write(text)

    def resize(self, pane, cols, rows):
        self._ptys[pane].setwinsize(rows, cols)

    def kill(self, pane):
        self._ptys[pane].close(force=True)

    def window(self, folder=None):
        subprocess.Popen([sys.executable, os.path.abspath(__file__)], cwd=self._folder(folder))

    def fullscreen(self):
        webview.windows[0].toggle_fullscreen()

    def title(self, text):
        webview.windows[0].set_title(text)

    def close(self):
        webview.windows[0].destroy()

    def pick(self, kind, theme):
        """File dialog; the file is copied into web/ (the page can only load files from there) as my-<name>, which git ignores."""
        chosen = webview.windows[0].create_file_dialog(webview.FileDialog.OPEN, file_types=TYPES[kind])
        if not chosen:
            return None
        name = f"my-{os.path.basename(chosen[0])}"
        shutil.copy(chosen[0], os.path.join(WEB, "themes", theme, name) if kind == "bg" else os.path.join(WEB, name))
        return name

    def open(self, url):
        if url.startswith(("https://", "http://")):  # links come from the program's output
            webbrowser.open(url)


def main():
    command = sys.argv[1:] or list(SHELL)
    command[0] = shutil.which(command[0]) or sys.exit(f"not found: {command[0]}")
    webview.create_window("Glasspane", os.path.join(WEB, "index.html"), js_api=Api(command),
                          width=1280, height=760, background_color="#0b1020", text_select=True)
    webview.start(icon=os.path.join(WEB, "terminal.ico"))
    os._exit(0)  # Windows ends the programs together with their consoles


if __name__ == "__main__":
    main()
