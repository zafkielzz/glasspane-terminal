"""A terminal that is a web page: web/index.html draws the background, the tabs and the terminals (xterm.js, WebGL);
this file opens the window (WebView2) and runs the real programs behind it (ConPTY), one per pane.

  .venv\\Scripts\\pythonw webterm.py [command ...]     default: PowerShell
"""
import ctypes, glob, json, os, queue, re, shutil, subprocess, sys, threading, time, webbrowser, winreg
from ctypes import wintypes

HERE = os.path.dirname(os.path.abspath(__file__))
if sys.stderr is None:  # pythonw has no console: keep errors somewhere
    sys.stdout = sys.stderr = open(os.path.join(HERE, "webterm.log"), "a", encoding="utf-8", buffering=1)

import webview
from webview.dom import DOMEventHandler
from winpty import PtyProcess

SHELLS = {"PowerShell": ["powershell", "-NoLogo"], "PowerShell 7": ["pwsh", "-NoLogo"], "cmd": ["cmd"], "WSL": ["wsl"]}  # the first: when none is chosen
SETTINGS = os.path.join(HERE, "settings.json")
WEB = os.path.join(HERE, "web")
PICTURES = (".mp4", ".webm", ".jpg", ".jpeg", ".png", ".webp", ".gif")
TYPES = {"intro": ("Video (*.mp4;*.webm)",), "bg": (f"Pictures and videos ({';'.join('*' + p for p in PICTURES)})",)}
TYPES["theme"] = TYPES["bg"]


def workshop():
    """The video wallpapers of Wallpaper Engine on this machine, to make themes of: [{title, path, preview}].
    The previews are copied to web/my-previews: the page can only show files inside web/."""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
            steam = winreg.QueryValueEx(key, "SteamPath")[0]
        with open(os.path.join(steam, "steamapps", "libraryfolders.vdf"), encoding="utf-8") as f:
            libraries = [p.replace("\\\\", "\\") for p in re.findall(r'"path"\s+"(.+)"', f.read())]
        folder = next(filter(os.path.isdir, (os.path.join(p, "steamapps", "workshop", "content", "431960") for p in libraries)))
    except (OSError, StopIteration):  # no Steam, no Wallpaper Engine
        return []
    old, previews, found = os.path.join(WEB, "my-workshop"), os.path.join(WEB, "my-previews"), []
    if os.path.isjunction(old):  # one day of this program linked to the folder: deleting web/ could have emptied it
        os.rmdir(old)
    os.makedirs(previews, exist_ok=True)
    for path in glob.glob(os.path.join(folder, "*", "project.json")):
        try:
            with open(path, encoding="utf-8") as f:
                item = json.load(f)
            if item["type"].lower() == "video":  # a scene is not a picture: unpacking it is another tool
                at = os.path.dirname(path)
                preview = os.path.basename(at) + os.path.splitext(item["preview"])[1]
                if not os.path.exists(os.path.join(previews, preview)):
                    shutil.copy(os.path.join(at, item["preview"]), os.path.join(previews, preview))
                found.append({"title": item["title"], "path": os.path.join(at, item["file"]), "preview": f"my-previews/{preview}"})
        except (OSError, ValueError, KeyError, AttributeError):
            pass
    return found


class FileOperation(ctypes.Structure):  # SHFILEOPSTRUCTW
    _fields_ = [("hwnd", wintypes.HWND), ("func", wintypes.UINT), ("source", wintypes.LPCWSTR), ("to", wintypes.LPCWSTR), ("flags", wintypes.WORD),
                ("aborted", wintypes.BOOL), ("names", wintypes.LPVOID), ("title", wintypes.LPCWSTR)]


def recycle(path):
    """Moves a file to the recycle bin, without a question. False: it is still there."""
    # FO_DELETE; FOF_SILENT, NOCONFIRMATION, ALLOWUNDO, NOERRORUI, WANTNUKEWARNING (asks when there is no bin)
    ctypes.windll.shell32.SHFileOperationW(ctypes.byref(FileOperation(func=3, source=path + "\0", flags=0x4454)))
    return not os.path.exists(path)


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
        return {"settings": settings, "themes": themes, "workshop": workshop(), "shells": [n for n, c in SHELLS.items() if shutil.which(c[0])]}

    def fonts(self):
        import clr  # comes with pywebview; here: only the settings panel asks
        clr.AddReference("System.Drawing")
        from System.Drawing.Text import InstalledFontCollection
        return [family.Name for family in InstalledFontCollection().Families]

    def save(self, settings):
        with open(SETTINGS, "w", encoding="utf-8") as f:
            json.dump(settings, f, indent=1, ensure_ascii=False)

    def start(self, pane, cols, rows, folder=None, shell=None):
        # the first pane runs the command of this window, if it was given one; the others the shell chosen in the settings
        command, self._command = self._command or SHELLS.get(shell) or SHELLS["PowerShell"], None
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
        # Glasspane.exe (make_release.ps1) is the program itself; from the sources, Python needs the file
        subprocess.Popen([sys.executable] + [os.path.abspath(__file__)] * (not getattr(sys, "frozen", False)), cwd=self._folder(folder))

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
        if kind == "theme":
            return self.adopt(chosen[0])
        name = f"my-{os.path.basename(chosen[0])}"
        shutil.copy(chosen[0], os.path.join(WEB, "themes", theme, name) if kind == "bg" else os.path.join(WEB, name))
        return name

    def remove(self, theme, name):
        """A background of a theme goes to the recycle bin; not the one its theme.json names."""
        folder = os.path.join(WEB, "themes", theme)
        path = os.path.join(folder, name)
        if os.path.basename(theme) != theme or os.path.basename(name) != name or not name.lower().endswith(PICTURES) or not os.path.isfile(path):
            return False
        with open(os.path.join(folder, "theme.json"), encoding="utf-8") as f:
            named = json.load(f)
        if name in (named.get("background"), named.get("idle")):
            return False
        for _ in range(20):  # the page has just stopped showing it: the file may be open a moment longer
            if recycle(path):
                return True
            time.sleep(.1)
        return False

    def adopt(self, path, name=None):
        """A new theme folder my-<name> around a picture or video: a second name for the same file, or a copy when it
        is on another drive. The page reads the colours from the picture and calls theme()."""
        if not (path.lower().endswith(PICTURES) and os.path.isfile(path)):
            return None
        name = name or os.path.splitext(os.path.basename(path))[0]
        slug = re.sub(r"[^\w-]+", "-", name).strip("-").lower() or "theme"
        folder, n = f"my-{slug}", 1
        while os.path.exists(os.path.join(WEB, "themes", folder)):
            folder, n = f"my-{slug}-{n + 1}", n + 1
        to = os.path.join(WEB, "themes", folder, os.path.basename(path))
        os.makedirs(os.path.dirname(to))
        try:
            os.link(path, to)
        except OSError:
            shutil.copy(path, to)
        return {"folder": folder, "file": os.path.basename(to), "name": name}

    def theme(self, folder, theme):
        """Writes the theme.json of a folder that adopt() made."""
        if folder.startswith("my-") and os.path.basename(folder) == folder:
            with open(os.path.join(WEB, "themes", folder, "theme.json"), "w", encoding="utf-8") as f:
                json.dump(theme, f, indent=1, ensure_ascii=False)

    def open(self, url):
        if url.startswith(("https://", "http://")):  # links come from the program's output
            webbrowser.open(url)


def main():
    command = sys.argv[1:]
    if command:
        command[0] = shutil.which(command[0]) or sys.exit(f"not found: {command[0]}")
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("Glasspane")  # or the taskbar shows Python's icon, not the window's
    window = webview.create_window("Glasspane", os.path.join(WEB, "index.html"), js_api=Api(command),
                                   width=1280, height=760, background_color="#0b1020", text_select=True)

    def dropped(event):  # a picture or video on the settings panel: a new theme
        for file in event["dataTransfer"]["files"][:1]:
            window.evaluate_js(f"api.adopt({json.dumps(file.get('pywebviewFullPath', ''))}).then(newTheme)")

    def listen():
        panel = window.dom.get_element("#panel")
        panel.events.dragover += DOMEventHandler(lambda event: None, True)  # or the page does not get the drop
        panel.events.drop += DOMEventHandler(dropped, True)

    webview.start(listen, icon=os.path.join(WEB, "terminal.ico"))
    os._exit(0)  # Windows ends the programs together with their consoles


if __name__ == "__main__":
    main()
