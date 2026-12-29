// Rain on the glass: a layer over the background and under the panes. Every drop is a small lens that shows the
// background upside down, so it needs a picture or video background. rain(true / false) starts and stops it.
const RAIN = `
precision highp float;
uniform vec2 size;        // of the window, in pixels
uniform float time;       // seconds
uniform sampler2D scene;  // the background

float hash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }

// A round drop, seen at distance d from its middle. The largest one at this pixel stays in
// best = (where to look in the background instead, how much drop, light: a glint above, a dark rim below zero).
void drop(vec2 d, float r, inout vec4 best) {
  float far = length(d), m = smoothstep(r, r * .8, far);
  if (r > .0005 && m > best.z) best = vec4(d * -3.5, m, smoothstep(.45 * r, .1 * r, length(d + r * vec2(.3, .35))) - .35 * smoothstep(.5 * r, r, far));
}

// drops that stay where they fell and dry: at most one in each cell of a grid, another one every round
void still(vec2 uv, float cells, inout vec4 best) {
  vec2 cell = floor(uv * cells);
  float clock = time * (.02 + .04 * hash(cell)) + hash(cell + 5.), age = fract(clock);
  vec2 id = cell + floor(clock) * 13.;
  if (hash(id) < .45) return;
  float r = .1 + .2 * hash(id + 3.);  // of the cell; the drop stays inside it
  vec2 at = r + (1. - 2. * r) * vec2(hash(id + 1.), hash(id + 2.));
  drop((fract(uv * cells) - at) / cells, r / cells * smoothstep(0., .02, age) * sqrt(1. - age), best);
}

// drops that run down, each in its column on a wavy path, and leave small ones behind that dry
void running(vec2 uv, float columns, inout vec4 best) {
  float column = floor(uv.x * columns), h = hash(vec2(column, columns));
  float clock = time * (.04 + .06 * h) + h * 7., fall = fract(clock), h2 = hash(vec2(column, floor(clock)));
  if (h2 < .5) return;  // not in every column, not every time
  float x = (column + .5 + .25 * sin(uv.y * 6. + h2 * 40.)) / columns;
  float y = (fall + .015 * sin(fall * 50.)) * 1.6 - .3, r = .006 + .007 * h2, above = y - uv.y;  // it sticks and slips
  drop(vec2(uv.x - x, (uv.y - y) * .85), r, best);
  if (above > 0.) drop(vec2(uv.x - x, (fract(uv.y * 55.) - .5) / 55.), r * .55 * (1. - smoothstep(0., .45, above)), best);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size.y;  // from the top left, the height is 1
  vec4 best = vec4(0.);
  still(uv, 9., best);
  still(uv + 3.3, 21., best);
  running(uv, 11., best);
  running(uv + .37, 19., best);
  vec3 seen = texture2D(scene, gl_FragCoord.xy / size + best.xy * vec2(size.y / size.x, -1.)).rgb;
  gl_FragColor = vec4(seen * (1. + min(best.w, 0.)) + .35 * max(best.w, 0.), 1.) * best.z;
}`

let rainLoop, rainGl, rainScene, rainSent = 0  // rainScene: the background the drops show; rainSent: when it was last copied

function rain(on) {
  $('rain').hidden = !on
  cancelAnimationFrame(rainLoop)
  if (on && !still.matches) rainLoop = requestAnimationFrame(rainFrame)
}

function rainSetup(canvas) {
  const gl = canvas.getContext('webgl'), program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'], [gl.FRAGMENT_SHADER, RAIN]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)  // one triangle, larger than the window
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'p'))
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const name of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + name], gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  return { gl, size: gl.getUniformLocation(program, 'size'), time: gl.getUniformLocation(program, 'time') }
}

function rainFrame(now) {
  rainLoop = requestAnimationFrame(rainFrame)
  const canvas = $('rain'), scene = $('bg').lastElementChild, video = scene?.tagName === 'VIDEO'
  const { gl, size, time } = rainGl ??= rainSetup(canvas), w = Math.round(innerWidth * devicePixelRatio), h = Math.round(innerHeight * devicePixelRatio)
  if (canvas.width !== w || canvas.height !== h) {
    Object.assign(canvas, { width: w, height: h })
    gl.viewport(0, 0, w, h)
  }
  const loaded = video ? scene.readyState > 1 : scene?.complete && scene.naturalWidth
  if (loaded && (scene !== rainScene || video && now - rainSent > 100)) {  // of a video, ten pictures a second are enough for a drop
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, scene)
    rainScene = scene
    rainSent = now
  }
  if (!scene || !rainScene) return gl.clear(gl.COLOR_BUFFER_BIT)  // a theme of colours only: no rain; a picture still loading: the one before
  gl.uniform2f(size, w, h)
  gl.uniform1f(time, now / 1000)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}
