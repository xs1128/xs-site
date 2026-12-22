type Context = WebGLRenderingContext | WebGL2RenderingContext;

/* Browsers without a GPU draw in software, where every pixel hurts. */
export function isSoftwareRendered(context: Context): boolean {
  const info = context.getExtension('WEBGL_debug_renderer_info');
  const name = context.getParameter(
    info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER,
  );
  return /swiftshader|llvmpipe|software|basic render/i.test(String(name));
}

/* `failIfMajorPerformanceCaveat` alone is not enough: Chrome can hand out its
   software renderer all the same. */
export function hasGpu(): boolean {
  const probe = document
    .createElement('canvas')
    .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!probe) return false;
  const isSoftware = isSoftwareRendered(probe);
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  return !isSoftware;
}
