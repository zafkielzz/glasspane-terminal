# Glasspane

A Windows terminal with glass panes over moving pictures. Every theme has its own background, colours and start
animation, and a theme is just a folder, so it is easy to make your own.

![Start animations](docs/intros.gif)

![Panes, one zoomed, the others as live miniatures](docs/panes.jpg)

- **Eight themes**, each with its own start animation. All of the art is drawn by code (GLSL), no pictures from elsewhere.
- **Your own backgrounds**: pictures or videos, added from the settings panel.
- **Panes and tabs**: three layouts, move a pane to another tab, zoom one pane while the others keep running as live miniatures.
- Real programs through ConPTY, text drawn on the GPU by [xterm.js](https://xtermjs.org). English and Vietnamese.

## Run it

Needs Windows 10 or 11 with [Python 3.12](https://www.python.org) (other versions are not tested) and WebView2 (part of Windows 11).

```powershell
git clone https://github.com/zafkielzz/glasspane-terminal
cd glasspane-terminal
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\pythonw webterm.py
```

`pythonw webterm.py <command ...>` starts another program instead of PowerShell.

Optional: add this line to your PowerShell profile (`notepad $PROFILE`). New panes then open in the current folder, and the
start animation plays when you start [Claude Code](https://claude.com/claude-code) with `claude`.

```powershell
. "C:\path\to\glasspane-terminal\shell-integration.ps1"
```

## Shortcuts

All with Ctrl+Shift. **F1** shows this list in the terminal.

| Panes | | Tabs, windows | | Other | |
|---|---|---|---|---|---|
| `Enter` | add | `T` | new tab | `+` `-` | text size |
| `W` | close | `Q` | close tab | `Backspace` | default text size |
| `Z` | zoom / back | `→` `←` | next / previous tab | `F11` | full screen |
| `M` | move to another tab | `N` | new window | `F2` | settings |
| `L` | change the layout | | | `F1` | shortcuts |
| `F` `B` | swap with next / previous | | | | |
| `]` `[`, `1`…`9` | go to a pane | | | | |

## Make a theme

Copy a folder in `web/themes/` and change it. Restart the terminal and it is in the list.

| File | |
|---|---|
| `theme.json` | name, colours, and the title, font and length of the animation. Optional: `"mouse"`, what the mouse leaves behind (`ink`, `ripple`, `star`, `spark`, `ember`, each with a colour, see `web/mouse.js`); `"light": true` for dark text on a bright picture, with `"dim"`, the least glass (%) that keeps it readable |
| `background.jpg` | the default background, any picture or video (name it in `theme.json`); other pictures in the folder show up in the gallery |
| `intro.webm` | the start animation, any video |
| `theme.glsl` | only if you draw them with code: `scene()` is the animation, `art()` the background |

A theme with only `name`, `day` and `night` (two other folders) changes between them at 21:00 and 6:00. Folders named `my-…` are
ignored by git, for themes with art you may not share.

To draw with code (needs a GPU):

```powershell
.venv\Scripts\pip install numpy pillow moderngl imageio-ffmpeg
.venv\Scripts\python make_intro.py moon background     # background.jpg, from art()
.venv\Scripts\python make_intro.py moon preview.png    # 12 frames on one sheet, takes seconds
.venv\Scripts\python make_intro.py moon                # intro.webm
```

`web/themes/common.glsl` lists what a scene can use. Pull requests with new themes are welcome: please send only art you made
yourself or that has a free license (say which).

Two animations flash: Storm (lightning) and Warp (one white flash). Settings → Start animation → Off turns them off.

## Tiếng Việt

Terminal cho Windows với các ô kính trên nền động. Mỗi theme là một thư mục trong `web/themes/`, có nền, màu và start animation
riêng. Giao diện tự chuyển sang tiếng Việt khi Windows dùng tiếng Việt; muốn chọn tay thì thêm `"lang": "vi"` vào `settings.json`. Cài đặt theo các lệnh ở phần *Run it*; bấm
Ctrl+Shift+F1 để xem phím tắt. Ảnh và video bạn tự thêm chỉ nằm trên máy bạn, git bỏ qua.

## License

MIT. [xterm.js](https://github.com/xtermjs/xterm.js) in `web/xterm/` is MIT too, see its [license](web/xterm/LICENSE).
