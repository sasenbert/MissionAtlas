import * as T from 'three';

export function reflectionProbe(space: boolean) {
  const size = 256;
  const pixels = new Uint16Array(size * (size / 2) * 4);
  const height = size / 2;
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * ((y + 0.5) / height - 0.5);
    const vertical = Math.sin(latitude);
    for (let x = 0; x < size; x++) {
      const longitude = Math.PI * 2 * (x + .5) / size;
      const tint = .91 + .09 * Math.cos(longitude + .8);
      let color;
      if (space) {
        const earth = T.MathUtils.smoothstep(-vertical, .1, .9);
        const scatter = earth * (.55 + .45 * tint);
        color = [.045 + .23 * scatter, .055 + .34 * scatter, .073 + .5 * scatter];
      } else {
        const sky = T.MathUtils.smoothstep(vertical, -.1, .64);
        const horizon = Math.exp(-Math.abs(vertical) * 4.3);
        color = [
          .12 + .22 * sky + .13 * horizon * tint,
          .13 + .33 * sky + .105 * horizon * tint,
          .14 + .53 * sky + .095 * horizon * tint,
        ];
      }
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) pixels[i + c] = T.DataUtils.toHalfFloat(color[c]);
      pixels[i + 3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new T.DataTexture(pixels, size, height, T.RGBAFormat, T.HalfFloatType);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.LinearSRGBColorSpace;
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
