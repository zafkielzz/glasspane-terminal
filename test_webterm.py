""".venv\\Scripts\\python test_webterm.py : the program side of webterm.py, without a window."""
import os, shutil
from webterm import Api, HERE


def output(api, panes):
    """What each pane printed until its program ended."""
    out, ended = {}, set()
    while len(ended) < panes:
        for pane, text in api.read():
            if text is None:
                ended.add(pane)
            else:
                out[pane] = out.get(pane, "") + text
    return out


api = Api([shutil.which("cmd"), "/q", "/k", "chcp 65001 >nul"])
api.start(1, 100, 30)
api.start(2, 100, 30, r"C:\Windows")  # a second pane: PowerShell, in another folder
api.write(1, "echo tiếng Việt: đường\r")
api.write(1, "exit\r")
api.write(2, "'in ' + $PWD.Path; exit\r")
out = output(api, 2)
assert out[1].count("tiếng Việt: đường") >= 2, out[1]  # typed and printed
assert r"in C:\Windows" in out[2], out[2]

# shell-integration.ps1 tells the page how each command ended; an empty line is not a command
api = Api([shutil.which("powershell"), "-NoLogo", "-NoProfile", "-NoExit", "-Command", f". '{os.path.join(HERE, 'shell-integration.ps1')}'"])
api.start(1, 100, 30)
api.write(1, "cmd /c exit 3\r\r'fine'\rexit\r")
marks = output(api, 1)[1]
assert marks.count("\x1b]133;C\x07") == 4 and "\x1b]133;D;3\x07" in marks and marks.count("\x1b]133;D;") <= 3, repr(marks)

# a new theme around a picture: a folder of its own, the page gives the colours
made = api.adopt(os.path.join(HERE, "docs", "demo.webp"), "Test: adopt")
try:
    assert made == {"folder": "my-test-adopt", "file": "demo.webp", "name": "Test: adopt"}, made
    assert api.adopt(__file__) is None  # not a picture
    api.theme(made["folder"], {"name": made["name"], "background": made["file"], "ansi": ["#000000"] * 16})
    themes = api.load()["themes"]
    assert themes[made["folder"]]["pictures"] == ["demo.webp"]
    added = os.path.join(HERE, "web", "themes", made["folder"], "my-ảnh nhầm.jpg")  # a background added by mistake
    open(added, "wb").close()
    assert not api.remove(made["folder"], "demo.webp")  # theme.json names it
    assert not api.remove(made["folder"], "theme.json") and not api.remove("..", "index.html") and not api.remove(made["folder"], "../plain/theme.json")
    assert api.remove(made["folder"], "my-ảnh nhầm.jpg") and not os.path.exists(added)
finally:
    shutil.rmtree(os.path.join(HERE, "web", "themes", made["folder"]))

assert "Consolas" in api.fonts()
loaded = api.load()
themes = loaded["themes"]
assert themes and all(os.path.isfile(v["path"]) for v in loaded["workshop"])
for name, theme in themes.items():
    if "day" in theme:  # only names two others
        assert all("background" in themes[theme[k]] for k in ("day", "night")), name
        continue
    assert theme.get("background") in (None, *theme["pictures"]) and len(theme["ansi"]) == 16, name
    assert theme.get("idle") in (None, *theme["pictures"]), name
print("ok")
