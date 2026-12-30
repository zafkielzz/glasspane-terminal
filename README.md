# Glasspane

A Windows terminal with glass panes over moving pictures. Every theme has its own background, colours and start
animation, and a theme is just a folder, so it is easy to make your own.

[![Demo: start animations, panes, themes and backgrounds](docs/demo.webp)](docs/demo.mp4)

*Click for the full video. The pictures in it belong to their artists: [sources](#backgrounds-in-the-demo).*

- **Your own backgrounds**: drop a picture or a video on the settings panel and it becomes a theme, with colours read from
  the picture. With Wallpaper Engine on the machine, its video wallpapers are listed there too. Only one plain theme is
  included, without pictures or a start animation; the backgrounds in the demo are linked below.
- **A background to look at**: after five quiet minutes the glass fades and only the background is left, until you touch a key
  or something is printed. A video background can play its sound. *Rain on the glass* puts drops over any picture: each one
  is a small lens that shows the background upside down. All of them are in the settings
  panel.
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

`pythonw webterm.py <command ...>` starts another program in the first pane. The settings panel has the shell of new
panes (PowerShell, PowerShell 7, cmd, WSL: the ones on the machine), the font and the text colour,
with four suggestions calculated from the background on the screen. The background can be turned off there, too.

To give Glasspane to somebody without Python: `.venv\Scripts\pip install pyinstaller`, then `.\make_release.ps1` makes
`dist\Glasspane.zip` (Glasspane.exe and all it needs; only the files of this repository go in).

Optional: add this line to your PowerShell profile (`notepad $PROFILE`). New panes then open in the current folder, and the
terminal answers to your commands: one that fails flashes its pane and gets the theme's mouse effect along its line; a long one
(over 10 seconds) that ends in another tab marks that tab.

```powershell
. "C:\path\to\glasspane-terminal\shell-integration.ps1"
```

## Shortcuts

All with Ctrl+Shift. **F1** shows this list and all features in the terminal. One more, without Shift: **Ctrl+F** finds a text in what the
pane has printed: Enter or `↓` for the next place, Shift+Enter or `↑` for the one before, Esc when done. Other programs that
fill the screen (vim, less) keep Ctrl+F for themselves: Ctrl+Shift+F finds in what they show. In Claude Code both find in the
whole conversation.

| Panes | | Tabs, windows | | Other | |
|---|---|---|---|---|---|
| `Enter` | add | `T` | new tab | `+` `-` | text size |
| `W` | close | `Q` | close tab | `Backspace` | default text size |
| `Z` | zoom / back | `→` `←` | next / previous tab | `F11` | full screen |
| `M` | move to another tab | `N` | new window | `F2` | settings |
| `L` | change the layout | | | `F1` | shortcuts |
| `]` `[`, `1`…`9` | go to a pane | | | `F` | find |

## Backgrounds in the demo

The backgrounds shown in the demo come from the Wallpaper Engine workshop and belong to their artists. They are **not** part of
this repository and not covered by its license: get them from their own pages, then add the picture or video in the settings panel.

- [Ghibli Coffee Shop](https://steamcommunity.com/sharedfiles/filedetails/?id=3268056062), from [this YouTube video](https://www.youtube.com/watch?v=zhDwjnYZiCo)
- [夏日海滨 (summer seaside)](https://steamcommunity.com/sharedfiles/filedetails/?id=3324181838)
- [Sword Art Online](https://steamcommunity.com/sharedfiles/filedetails/?id=2593565229)
- [Violet Evergarden, ink painting](https://steamcommunity.com/sharedfiles/filedetails/?id=3026085319)
- [Aemeath - Wuthering Waves Player](https://steamcommunity.com/sharedfiles/filedetails/?id=3683176053) (character: Wuthering Waves, Kuro Games)

Is one of them yours and you want it removed? Please open an issue.

## Make a theme

The quick way: settings → *New theme from a picture / video*, then change the `theme.json` it wrote. Or copy a folder in
`web/themes/` and change it. Restart the terminal and it is in the list.

| File | |
|---|---|
| `theme.json` | name, colours, and the title, font and length of the animation. Optional: `"mouse"`, what the mouse leaves behind (`ink`, `ripple`, `star`, `spark`, `ember`, each with a colour, see `web/mouse.js`); `"light": true` for dark text on a bright picture, with `"dim"`, the least glass (%) that keeps it readable; `"idle"`, a picture of the folder shown after five minutes without a key or the mouse |
| `background.jpg` | the default background, any picture or video (name it in `theme.json`); other pictures in the folder show up in the gallery |
| `intro.webm` | the start animation, any video; plays when the terminal opens and when you pick the theme |
| `theme.glsl` | only if you draw them with code: `scene()` is the animation, `art()` the background |

A theme with only `name`, `day` and `night` (two other folders) changes between them at 21:00 and 6:00. Folders named `my-…` are
ignored by git, for themes with art you may not share.

To draw with code (needs a GPU):

```powershell
.venv\Scripts\pip install numpy pillow moderngl imageio-ffmpeg
.venv\Scripts\python make_intro.py my-theme background     # background.jpg, from art()
.venv\Scripts\python make_intro.py my-theme preview.png    # 12 frames on one sheet, takes seconds
.venv\Scripts\python make_intro.py my-theme            # intro.webm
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
