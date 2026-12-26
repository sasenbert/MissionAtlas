import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = `
  varying vec2 coord;
  void main(){ coord = uv; gl_Position = vec4(position.xy,0.,1.); }
`;

export class FlightOutput {
  private readonly target: T.WebGLRenderTarget | null;
  private readonly glow = new T.WebGLRenderTarget(1,1,{
    type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  private readonly uniforms = {
    frame: { value: null as T.Texture | null },
    glowMap: { value: this.glow.texture },
    pixel: { value: new T.Vector2() },
  };

  // Threshold before reducing the image, so small sources survive downsampling.
  private readonly extract = new FullScreenQuad(new T.ShaderMaterial({
    uniforms: this.uniforms, depthTest: false, depthWrite: false, vertexShader,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D frame;
      uniform vec2 pixel;
      vec3 bright(vec2 offset) {
        vec3 c = texture2D(frame, coord + offset * pixel).rgb;
        float l = dot(c,vec3(.2126,.7152,.0722));
        return min(c,vec3(8.)) * smoothstep(.91,1.9,l);
      }
      void main() {
        vec3 light = bright(vec2(-.5,-.5)) + bright(vec2(.5,-.5))
          + bright(vec2(-.5,.5)) + bright(vec2(.5,.5));
        gl_FragColor = vec4(light * .25, 1.);
      }
    `,
  }));

  private readonly quad = new FullScreenQuad(new T.ShaderMaterial({
    uniforms: this.uniforms, depthTest: false, depthWrite: false, vertexShader,
    fragmentShader: `
      varying vec2 coord;
      #include <common>
      #include <dithering_pars_fragment>
      uniform sampler2D frame, glowMap;
      uniform vec2 pixel;
      vec3 halo(float level) {
        vec2 d = pixel * exp2(level);
        return .25 * (textureLod(glowMap, coord + d, level).rgb
                    + textureLod(glowMap, coord - d, level).rgb
                    + textureLod(glowMap, coord + vec2(d.x,-d.y), level).rgb
                    + textureLod(glowMap, coord + vec2(-d.x,d.y), level).rgb);
      }
      void main() {
        vec3 color = texture2D(frame, coord).rgb;
        // Follow high-contrast edges without softening isolated stars or lettering.
        float n = texture2D(frame, coord + vec2(0.,pixel.y)).g;
        float s = texture2D(frame, coord - vec2(0.,pixel.y)).g;
        float e = texture2D(frame, coord + vec2(pixel.x,0.)).g;
        float w = texture2D(frame, coord - vec2(pixel.x,0.)).g;
        vec2 tangent = vec2(n-s,w-e);
        float contrast = length(tangent);
        if (contrast > .09) {
          vec2 offset = tangent * (.72 / contrast) * pixel;
          vec3 smoothEdge = .5 * (texture2D(frame, coord + offset).rgb + texture2D(frame, coord - offset).rgb);
          color = mix(color, smoothEdge, .55 * smoothstep(.09,.32,contrast));
        }
        color += .078 * halo(1.) + .055 * halo(2.5) + .038 * halo(4.);
        vec2 d = coord - .5;
        gl_FragColor = vec4(max(color, 0.) * (1. - .19 * dot(d,d)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }
    `,
    dithering: true,
  }));

  constructor(private readonly renderer: T.WebGLRenderer, high: boolean) {
    const hdr = renderer.extensions.has('EXT_color_buffer_float');
    this.target = hdr && high ? new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples),
      resolveDepthBuffer: false,
    }) : null;
  }

  render(scene: T.Scene, camera: T.PerspectiveCamera) {
    const target = this.target;
    if (!target) return this.renderer.render(scene, camera);
    const { width, height } = this.renderer.domElement;
    target.setSize(width, height);
    this.glow.setSize(Math.ceil(width/2), Math.ceil(height/2));
    this.uniforms.frame.value = target.texture;
    this.uniforms.pixel.value.set(1 / width, 1 / height);
    this.renderer.setRenderTarget(target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(this.glow);
    this.extract.render(this.renderer);
    this.renderer.setRenderTarget(null);
    this.quad.render(this.renderer);
  }
}
