"""Draws the background and the start animation of a theme on the GPU, from web/themes/<theme>/theme.glsl.

  python make_intro.py <theme> background      background.jpg, from `vec3 art(vec2 uv, vec2 p)` (not needed if you bring a picture)
  python make_intro.py <theme> preview.png     12 frames of the start animation on one sheet, to judge it quickly
  python make_intro.py <theme>                 intro.webm, from `vec3 scene(vec2 uv, vec2 p)`
web/themes/common.glsl lists what both functions can use. The background plays inside the scene from its start, as it
does behind the terminal, so the end of the animation fits the background.
needs: pip install numpy pillow moderngl imageio-ffmpeg
"""
import json, os, subprocess, sys

import imageio_ffmpeg
import moderngl
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
THEMES = os.path.join(HERE, "web", "themes")
W, H, FPS = 1920, 1080, 60
FFMPEG = [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error"]
RAW = ["-f", "rawvideo", "-pix_fmt", "rgb24"]
QUAD = "#version 330\nin vec2 at; out vec2 v; void main() { v = vec2(at.x, -at.y) * .5 + .5; gl_Position = vec4(at, 0, 1); }"
# glow: the picture blurred at several sizes (its mipmaps); gone at the end, so the background is shown as it is
FINISH = """#version 330
in vec2 v; out vec3 o; uniform sampler2D img; uniform float t, T, strength; uniform vec2 R;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
void main() {
  vec2 q = vec2(v.x, 1. - v.y);
  vec3 glow = vec3(0);
  for (int l = 2; l < 7; l++) for (int k = 0; k < 4; k++) {
    vec2 d = (vec2(k & 1, k >> 1) - .5) * exp2(float(l)) / R;
    glow += max(textureLod(img, q + d, float(l)).rgb - .7, 0.) / 4.;
  }
  o = texture(img, q).rgb + glow * .35 * strength * (1. - smoothstep(T - 3., T - 1., t)) + (h(gl_FragCoord.xy) - .5) / 255.;
}"""


def title(text, font, size):
    """White letters on black, spaced out, in the middle of the frame."""
    im = Image.new("L", (W, H))
    font, gap = ImageFont.truetype(font, size), size * 0.32
    x = (W - sum(font.getlength(c) + gap for c in text) + gap) / 2
    for c in text:
        ImageDraw.Draw(im).text((x, H / 2), c, font=font, fill=255, anchor="lm")
        x += font.getlength(c) + gap
    return im


def main():
    folder = os.path.join(THEMES, sys.argv[1])
    sheet = sys.argv[2] if len(sys.argv) > 2 else None
    with open(os.path.join(folder, "theme.json"), encoding="utf-8") as f:
        colours = json.load(f)
    seconds, text, font, size, glow = (colours["intro"][k] for k in ("seconds", "title", "font", "size", "glow"))
    still = sheet == "background"
    source = ""
    for path in (os.path.join(THEMES, "common.glsl"), os.path.join(folder, "theme.glsl")):
        with open(path, encoding="utf-8") as f:
            source += f.read() + "\n"

    gl = moderngl.create_standalone_context()
    quad = gl.buffer(np.array([-1, -1, 3, -1, -1, 3], "f4"))
    programs = [gl.program(vertex_shader=QUAD, fragment_shader=s)
                for s in (source + f"void main() {{ o = {'art' if still else 'scene'}(v, (v - .5) * vec2(R.x / R.y, -1)); }}", FINISH)]
    draws = [gl.vertex_array(p, [(quad, "2f", "at")]) for p in programs]
    values = {"R": (W, H), "T": seconds, "strength": glow, "bg": 0, "title_img": 1, "img": 2, "extra": 3}
    values.update({"c_" + k: tuple(int(colours[k][i:i + 2], 16) / 255 for i in (1, 3, 5))
                   for k in ("bg", "bg_center", "accent", "accent2", "gold")})
    for p in programs:
        for k, v in values.items():
            if k in p:
                p[k].value = v
    bg = gl.texture((W, H), 3)
    bg.use(0)
    t = gl.texture((W, H), 1, title(text, font, size).tobytes())
    t.use(1)
    if "extra" in colours["intro"]:
        im = Image.open(os.path.join(folder, colours["intro"]["extra"])).convert("RGBA")
        extra = gl.texture(im.size, 4, im.tobytes())
        extra.build_mipmaps()
        extra.use(3)
    img = gl.texture((W, H), 3, dtype="f2")
    img.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR)
    img.repeat_x = img.repeat_y = False
    first, last = gl.framebuffer([img]), gl.framebuffer([gl.texture((W, H), 3)])

    def draw(second):
        for p in programs:
            if "t" in p:
                p["t"].value = second
        first.use()
        draws[0].render()
        img.build_mipmaps()
        img.use(2)
        last.use()
        draws[1].render()
        return np.frombuffer(last.read(components=3, alignment=1), "u1").reshape(H, W, 3)[::-1]  # bottom row first

    if still:
        Image.fromarray(draw(0)).save(os.path.join(folder, "background.jpg"), quality=93)
        return
    path = os.path.join(folder, colours["background"])
    video = path.endswith((".mp4", ".webm"))
    frames = subprocess.Popen(FFMPEG + (["-stream_loop", "-1"] if video else ["-loop", "1", "-framerate", str(FPS)]) + ["-i", path,
                              "-t", str(seconds + 1), "-vf", f"fps={FPS},scale={W}:{H}", *RAW, "-"], stdout=subprocess.PIPE)
    count = int(seconds * FPS)
    wanted = {round((i + 0.5) * count / 12) for i in range(11)} | {count - 1}
    shots = []
    if not sheet:
        out = subprocess.Popen(FFMPEG + [*RAW, "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libvpx-vp9", "-crf", "33", "-b:v", "0",
                                         "-cpu-used", "4", "-row-mt", "1", "-pix_fmt", "yuv420p", os.path.join(folder, "intro.webm")],
                               stdin=subprocess.PIPE)
    for k in range(count):
        data = frames.stdout.read(W * H * 3)
        if sheet and k not in wanted:
            continue
        bg.write(data)
        picture = draw(k / FPS)
        if sheet:
            shots.append(Image.fromarray(picture).resize((640, 360), Image.LANCZOS))
        else:
            out.stdin.write(picture.tobytes())
    frames.kill()
    if sheet:
        im = Image.new("RGB", (640 * 3, 360 * 4))
        for i, s in enumerate(shots):
            im.paste(s, (i % 3 * 640, i // 3 * 360))
        im.save(sheet)
        return
    out.stdin.close()
    if out.wait():
        sys.exit("ffmpeg failed")


if __name__ == "__main__":
    main()
