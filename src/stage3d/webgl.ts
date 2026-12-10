/** Whether this webview can give us a WebGL2 context we should use. Checked once, lazily. */
let cached: boolean | null = null;
let direct3dHardware = false;
let rendererName = "";

/** The renderer's name `webgl2Available` read ("" before it ran, or when there is none). */
export function webglRenderer(): string {
  return rendererName;
}

/** A renderer that draws on the CPU: SwiftShader, Mesa's llvmpipe, Microsoft Basic Render. */
export function isSoftwareRenderer(renderer: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|\bWARP\b/i.test(renderer);
}

/** ANGLE exposes the actual adapter and backend on Windows. An anonymous name needs the frame-time guard. */
export function isHardwareDirect3D(renderer: string): boolean {
  return /^ANGLE\s*\(/i.test(renderer)
    && /\b(?:Direct3D|D3D)(?:11|12)\b/i.test(renderer)
    && /\b(?:NVIDIA|AMD|ATI|Intel|Qualcomm|Adreno)\b/i.test(renderer)
    && !isSoftwareRenderer(renderer);
}

/** Check the current adapter before carrying forward an automatic fallback from an older launch. */
export function hasHardwareDirect3D(): boolean {
  return webgl2Available() && direct3dHardware;
}

declare global {
  interface Window {
    /** The `?shot=` harness and the layout suite run on SwiftShader and must see the 3D neck. */
    __YAMES_ALLOW_SOFTWARE_GL__?: boolean;
  }
}

/**
 * WebGL2, on a real GPU. A software renderer is refused on purpose: measured on
 * a running Take it costs about nine CPU cores (against a fifth of one on a GPU),
 * and the click shares that CPU. Those machines get the SVG neck instead.
 *
 * The name is not always there to read (WebKitGTK reports "Apple GPU" on every
 * Linux machine), so this is the first of two checks: the controller also
 * times a few frames once the engine has compiled (`speed.ts`).
 */
export function webgl2Available(): boolean {
  if (cached !== null) return cached;
  try {
    if (typeof window === "undefined" || !("WebGL2RenderingContext" in window)) return (cached = false);
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2", { powerPreference: "high-performance" }) as WebGL2RenderingContext | null;
    let ok = !!gl;
    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
      rendererName = renderer;
      direct3dHardware = isHardwareDirect3D(renderer);
      if (isSoftwareRenderer(renderer) && !window.__YAMES_ALLOW_SOFTWARE_GL__) ok = false;
    }
    cached = ok;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}
