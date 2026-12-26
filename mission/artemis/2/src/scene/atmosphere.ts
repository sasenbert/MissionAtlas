import * as T from 'three';
import { EQUATOR } from '../mission/coordinates';

export const atmosphereHeight = 95_000;
const width = 128;
const height = 56;
const minCosine = -0.2;

export function opticalDepth() {
  const values = new Uint8Array(width * height * 4);
  const ceiling = EQUATOR + atmosphereHeight;
  for (let y = 0; y < height; y++) {
    const altitude = atmosphereHeight * (y / (height - 1)) ** 2;
    const eye = EQUATOR + altitude;
    for (let x = 0; x < width; x++) {
      const mu = minCosine + (1 - minCosine) * x / (width - 1);
      const b = eye * mu;
      const toSurface = b * b - eye * eye + EQUATOR ** 2;
      const outer = -b + Math.sqrt(Math.max(0, b * b - eye * eye + ceiling ** 2));
      const ray = mu < 0 && toSurface > 0 ? Math.max(0, -b - Math.sqrt(toSurface)) : outer;
      let molecules = 0, aerosols = 0, ozone = 0;
      const segments = 52;
      for (let i = 0; i < segments && ray > 0; i++) {
        const a = ray * (i / segments) ** 2, z = ray * ((i + 1) / segments) ** 2;
        const t = (a + z) / 2;
        const h = Math.max(0, Math.sqrt(eye * eye + t * (t + 2 * b)) - EQUATOR);
        molecules += Math.exp(-h / 8000) * (z - a);
        aerosols += Math.exp(-h / 1200) * (z - a);
        ozone += Math.max(0, 1 - Math.abs(h - 25_000) / 15_000) * (z - a);
      }
      const encode = (value: number) => Math.round(255 * Math.log2(1 + value) / 23);
      values.set([encode(molecules), encode(aerosols), encode(ozone), 255], (y * width + x) * 4);
    }
  }
  const texture = new T.DataTexture(values, width, height);
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const atmosphericScattering = `
  const vec3 rayleigh = vec3(5.802e-6, 13.558e-6, 33.100e-6);
  const vec3 aerosol = vec3(4.0e-6);
  const vec3 extinction = vec3(4.44e-6);
  const vec3 ozoneAbsorb = vec3(.650e-6, 1.881e-6, .085e-6);
  const float airTop = ${atmosphereHeight.toFixed(1)};
  uniform sampler2D depthLut;

  vec2 sphereInterval(vec3 origin, vec3 ray, float sphereRadius) {
    float a = dot(ray, ray);
    float b = dot(origin, ray);
    // Closest approach stays well conditioned even at lunar distances.
    vec3 impact = cross(origin, ray);
    float disc = a * sphereRadius * sphereRadius - dot(impact, impact);
    if (disc < 0.) return vec2(-1.);
    float d = sqrt(disc);
    return vec2(-b - d, -b + d) * (radius / a);
  }

  vec3 airExtinction(vec3 depth) {
    return exp(-(depth.x * rayleigh + depth.y * extinction + depth.z * ozoneAbsorb));
  }

  vec3 sunThroughAir(vec3 p) {
    float height = clamp((length(p) - 1.) * radius, 0., airTop);
    float mu = dot(normalize(p), normalize(sun * inverseAxes));
    float horizon = -sqrt(max(0., 1. - 1. / max(1., dot(p, p))));
    float visible = smoothstep(horizon - .0046, horizon + .0046, mu);
    if (visible <= 0.) return vec3(0.);
    vec2 uv = vec2((max(mu, horizon) + .2) / 1.2, sqrt(height / airTop));
    uv = (clamp(uv, 0., 1.) * vec2(${width - 1}.0, ${height - 1}.0) + 0.5) / vec2(${width}.0, ${height}.0);
    vec3 depth = exp2(textureLod(depthLut, uv, 0.).rgb * 23.) - 1.;
    return airExtinction(depth) * visible;
  }

  vec3 scatterAir(vec3 origin, vec3 ray, vec3 direction, vec2 interval, bool hitGround, out vec3 transmission) {
    float entry = max(interval.x, 0.);
    float distance = interval.y - entry;
    transmission = vec3(1.);
    if (distance < .01) return vec3(0.);
    vec3 optical = vec3(0.), result = vec3(0.);
    float mu = dot(direction, sun);
    const float g = 0.76;
    float rayPhase = 3. / (16. * PI) * (1. + mu * mu);
    float miePhase = (1. - g * g) / (4. * PI * pow(max(.055, 1. + g * g - 2. * g * mu), 1.5));
    float t0 = entry;
    bool fromGround = !hitGround && length(origin) < 1.0006;
    bool toGround = hitGround && length(origin) > 1.002;
    for (int i = 0; i < AIR_STEPS; i++) {
      float u = float(i + 1) / float(AIR_STEPS);
      float fraction = fromGround ? u * u : toGround ? u * (2. - u) : u;
      float t1 = entry + distance * fraction;
      vec3 p = origin + ray * ((t0 + t1) * .5 / radius);
      float height = max(0., (length(p) - 1.) * radius);
      vec3 local = vec3(exp(-height / 8000.), exp(-height / 1200.), max(0., 1. - abs(height - 25000.) / 15000.)) * (t1 - t0);
      vec3 light = airExtinction(optical + local * .5) * sunThroughAir(p);
      result += light * (rayleigh * local.x * rayPhase + aerosol * local.y * miePhase);
      optical += local;
      t0 = t1;
    }
    transmission = airExtinction(optical);
    return result * 17.;
  }
`;
