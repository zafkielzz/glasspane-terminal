""".venv\\Scripts\\python test_webterm.py : the program side of webterm.py, without a window."""
import shutil
from webterm import Api

api = Api([shutil.which("cmd"), "/q", "/k", "chcp 65001 >nul"])
api.start(1, 100, 30)
api.start(2, 100, 30, r"C:\Windows")  # a second pane: PowerShell, in another folder
api.write(1, "echo tiếng Việt: đường\r")
api.write(1, "exit\r")
api.write(2, "'in ' + $PWD.Path; exit\r")
out, ended = {1: "", 2: ""}, set()
while len(ended) < 2:
    for pane, text in api.read():
        if text is None:
            ended.add(pane)
        else:
            out[pane] += text
assert out[1].count("tiếng Việt: đường") >= 2, out[1]  # typed and printed
assert r"in C:\Windows" in out[2], out[2]

themes = api.load()["themes"]
assert themes
for name, theme in themes.items():
    if "day" in theme:  # only names two others
        assert all("background" in themes[theme[k]] for k in ("day", "night")), name
        continue
    assert theme.get("background") in (None, *theme["pictures"]) and len(theme["ansi"]) == 16, name
print("ok")
