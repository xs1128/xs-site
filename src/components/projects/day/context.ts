const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|basic render/i;

export function openContext(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const chip = info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL);
  return SOFTWARE_RENDERER.test(String(chip)) ? null : gl;
}
