import * as T from 'three';
import { asset, EQUATOR, POLE, padFrame, padOrigin } from '../mission/coordinates';
import { atmosphericScattering, opticalDepth } from './atmosphere';
import { surface as defaultSurface } from './geometry';

const polarRatio = POLE / EQUATOR;

export function earthGlobe(surface = defaultSurface, orbitOnly = false) {
  const texture = surface('textures/blue-marble.jpg');
  texture.wrapS = T.RepeatWrapping;
  const clouds = surface('textures/earth-clouds.webp', false);
  clouds.wrapS = T.RepeatWrapping;
  const cityLights = surface('textures/earth-night-4k.webp', false);
  cityLights.wrapS = T.RepeatWrapping;
  const stars = surface('textures/stars-8k.webp');
  stars.wrapS = T.RepeatWrapping;
  const padInverse = padFrame.clone().invert();
  const detail = orbitOnly ? () => texture : surface;
  const grass = detail('textures/materials/grass_path_2.jpg');
  const pavement = detail('textures/materials/concrete_floor_02.jpg');
  if (!orbitOnly) grass.wrapS = grass.wrapT = pavement.wrapS = pavement.wrapT = T.RepeatWrapping;
  const material = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    defines: { AIR_STEPS: 12 },
    uniforms: {
      grass: { value: grass }, pavement: { value: pavement },
      localEye: { value: new T.Vector3() },
      toPad: { value: new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(padInverse)) },
      earthMap: { value: texture }, florida: { value: detail('textures/florida-sentinel.jpg') },
      kennedy: { value: detail('textures/lc39b-detail.jpg') }, cloudMap: { value: clouds },
      cityLights: { value: cityLights }, starMap: { value: stars }, depthLut: { value: opticalDepth() },
      eye: { value: new T.Vector3() }, viewFrame: { value: new T.Matrix3() }, skyFrame: { value: new T.Matrix3() },
      lens: { value: new T.Vector2() }, sun: { value: new T.Vector3() }, surfaceTerm: { value: 0 },
      solarRadius: {value:.00465}, depthFactor: { value: 0 }, cloudDrift: { value: 0 },
    },
    vertexShader: `
      out vec2 ndc;
      void main() {
        ndc = position.xy;
        gl_Position = vec4(ndc, 1., 1.);
      }
    `,
    fragmentShader: `
      in vec2 ndc;
      uniform sampler2D earthMap, florida, kennedy, cloudMap, cityLights, starMap;
      uniform vec3 eye, sun, localEye;
      uniform mat3 toPad;
      uniform sampler2D grass, pavement;
      uniform mat3 viewFrame, skyFrame;
      uniform vec2 lens;
      uniform float solarRadius, surfaceTerm, depthFactor, cloudDrift;
      const float radius = ${EQUATOR.toFixed(1)};
      const float flattening = ${polarRatio.toFixed(12)};
      const vec3 inverseAxes = vec3(1., 1. / flattening, 1.);
      const float cloudRad = 1. + 4750. / radius;
      out vec4 resultColor;
      #define gl_FragColor resultColor
      #include <common>
      ${atmosphericScattering}

      vec2 uvFromNormal(vec3 normal) {
        return vec2(0.5 + atan(-normal.z, normal.x) / (2. * PI), 0.5 + asin(clamp(normal.y, -1., 1.)) / PI);
      }

      float feather(vec2 uv, float width) {
        vec2 edge = min(uv, 1. - uv);
        return smoothstep(0., width, min(edge.x, edge.y));
      }

      float cloudAt(vec3 point) {
        vec2 uv = uvFromNormal(normalize(point));
        uv.x += cloudDrift;
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= round(dx.x);
        dy.x -= round(dy.x);
        return textureGrad(cloudMap, uv, dx * .8, dy * .8).r;
      }

      vec3 surfaceColor(vec3 hit, vec3 ray, vec3 direction, float distance) {
        vec3 normal = normalize(hit * inverseAxes * inverseAxes);
        vec2 coords = uvFromNormal(normal);
        vec2 dx = dFdx(coords), dy = dFdy(coords);
        dx.x -= round(dx.x);
        dy.x -= round(dy.x);
        vec3 sampleColor = textureGrad(earthMap, coords, dx, dy).rgb;
        vec2 lonLat = (coords - .5) * vec2(360., 180.);
        vec2 regionalUv = (lonLat - vec2(-81.34, 28.10)) / vec2(1.09, 1.07);
        vec2 launchUv = (lonLat - vec2(-80.626, 28.6243)) / vec2(0.009, 0.0058);
        // Near LC-39B compute UVs in metres relative to the pad. Float32
        // longitude loses sub-metre precision at this scale.
        vec2 local = localEye.xz + (toPad * direction).xz * distance;
        if (distance < 3200. && length(localEye) < 4000.) {
          launchUv = vec2(.553886, .484884) + local * vec2(1./880.1, -1./642.8);
        }
        sampleColor = mix(sampleColor, texture(florida, regionalUv).rgb, feather(regionalUv, .13));
        sampleColor = mix(sampleColor, texture(kennedy, launchUv).rgb, feather(launchUv, .16));
        if (distance < 160. && length(localEye) < 800.) {
          float coverage = feather(launchUv, .16) * (1. - smoothstep(25., 160., distance));
          float lawn = smoothstep(.003,.045,sampleColor.g - (sampleColor.r + sampleColor.b) * .5);
          vec3 grain = mix(texture(pavement, local / 5.).rgb, texture(grass, local / 3.).rgb, lawn);
          sampleColor = mix(sampleColor, grain * .84 + sampleColor * .24, coverage);
        }

        vec3 p = hit * inverseAxes;
        float solarAltitude = dot(normal, sun);
        vec3 directColor = sunThroughAir(p);
        vec3 solarRay = sun * inverseAxes;
        float cloudDistance = sphereInterval(p, solarRay, cloudRad).y;
        float shadow = cloudAt(p + solarRay * (cloudDistance / radius));
        float indirect = .105 + .25 * smoothstep(-.21, .3, solarAltitude);
        vec3 reflected = sampleColor * (vec3(indirect * .91, indirect, indirect * 1.13)
          + directColor * (2.15 * sqrt(max(solarAltitude, 0.))) * (1. - .62 * smoothstep(.16, .86, shadow)));
        float water = smoothstep(.012, .075, sampleColor.b - sampleColor.r)
          * (1. - smoothstep(.09, .24, sampleColor.r));
        vec3 halfVector = normalize(sun - direction);
        float highlight = pow(clamp(dot(normal, halfVector), 0., 1.), 145.);
        reflected += 1.25 * water * highlight * directColor * max(solarAltitude, 0.) * (1. - .8 * shadow);
        float city = texture(cityLights, coords).r;
        vec3 lights = vec3(1., .63, .28) * .76 * pow(city, 2.25) * (1. - smoothstep(-.14, -.04, solarAltitude));
        vec3 twilight = vec3(.016, .034, .065) * (.22 + .78 * water);
        return reflected + lights + twilight * (1. - smoothstep(-.24, .12, solarAltitude));
      }

      void main() {
        vec3 viewRay = normalize(vec3(ndc * lens, -1.));
        vec3 direction = viewFrame * viewRay;
        vec3 origin = eye * inverseAxes;
        vec3 ray = direction * inverseAxes;
        float a = dot(ray, ray);
        float b = dot(origin, ray);
        vec3 impact = cross(origin, ray);
        float discriminant = length(origin) < 1.02 ? b * b - a * surfaceTerm
          : a * (1. - 4. / radius) - dot(impact, impact);
        bool groundHit = b < 0. && discriminant >= 0.;
        float groundDistance = groundHit ? radius * surfaceTerm / max(-b + sqrt(max(0., discriminant)), 1.e-10) : 1.e12;
        vec2 skyUv = uvFromNormal(normalize(skyFrame * viewRay));
        skyUv.x = 1. - skyUv.x;
        vec3 background = groundHit ? surfaceColor(eye + direction * (groundDistance / radius), ray, direction, groundDistance) : vec3(0.);
        float sunAngle = clamp(dot(direction, sun), -1., 1.);
        float separation = length(direction - sun);
        float angularWidth = max(.000001, .5 * fwidth(separation));
        // Compute gradients before branching at the limb and unwrap the RA seam.
        vec2 sx = dFdx(skyUv), sy = dFdy(skyUv);
        sx.x -= round(sx.x);
        sy.x -= round(sy.x);
        vec3 stars = textureGrad(starMap, skyUv, sx * 1.18, sy * 1.18).rgb;
        if (!groundHit) {

          float solarDisk = 1. - smoothstep(solarRadius - angularWidth, solarRadius + angularWidth, separation);
          background += vec3(12., 11.6, 10.7) * solarDisk + vec3(.24, .21, .18) / (1. + 2700. * (1. - sunAngle));
        }

        vec2 interval = sphereInterval(origin, ray, 1. + airTop / radius);
        interval.y = min(interval.y, groundDistance);
        vec3 transmission;
        vec3 air = scatterAir(origin, ray, direction, interval, groundHit, transmission);
        if (!groundHit) {
          float visibility = 1. - smoothstep(.015, .18, max(air.r, max(air.g, air.b)));
          background += min(pow(max(stars, vec3(0.)), vec3(1.28)), vec3(.64)) * .62 * visibility;
        }
        vec2 cloudBounds = sphereInterval(origin, ray, cloudRad);
        float cloudDistance = cloudBounds.x > 0. ? cloudBounds.x : cloudBounds.y;
        if (cloudBounds.y >= cloudBounds.x && cloudDistance > 0. && cloudDistance <= groundDistance) {
          vec3 point = origin + ray * (cloudDistance / radius);
          float mass = cloudAt(point);
          if (mass > .065) {
            vec3 normal = normalize(point);
            float sunFactor = smoothstep(-.17, .66, dot(normal, sun));
            float cloudDepth = max(0., mass - .065) * 2.15;
            float rim = 1. / (max(.20, abs(dot(normal, normalize(ray)))) + .04);
            float opacity = 1. - exp(-cloudDepth * rim);
            float litEdge = cloudAt(point + normalize(sun * inverseAxes) * .0016);
            vec3 sunlight = sunThroughAir(point);
            vec3 cloudColor = vec3(.072, .091, .124) * (.48 + .72 * sunFactor)
              + sunlight * (sunFactor * (.86 + .32 * smoothstep(-.08, .31, mass - litEdge)));
            background = mix(background, cloudColor, opacity);
            if (opacity > .92) groundDistance = min(cloudDistance, groundDistance);
          }
        }

        gl_FragDepth = groundDistance < 1.e11 ? min(1., log2(1. + max(0., -viewRay.z * groundDistance)) * depthFactor) : 1.;
        gl_FragColor = vec4(background * transmission + air, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -20;
  const rotation = new T.Quaternion(), matrix = new T.Matrix4(), eye = new T.Vector3();

  function configure(high: boolean, resolve = asset, redraw = () => {}, manager = T.DefaultLoadingManager) {
    if (!high) {
      material.defines.AIR_STEPS = 8;
      material.needsUpdate = true;
      return;
    }
    void new T.TextureLoader(manager).loadAsync(resolve('textures/clouds-8k.jpg')).then(image => {
      image.wrapS = T.RepeatWrapping;
      image.anisotropy = 8;
      material.uniforms.cloudMap.value = image;
      clouds.dispose();
      redraw();
    }).catch(() => console.warn('Using low resolution clouds.'));
    void new T.TextureLoader(manager).loadAsync(resolve('textures/earth-day-8k.webp')).then((image) => {
      image.colorSpace = T.SRGBColorSpace;
      image.wrapS = T.RepeatWrapping;
      image.anisotropy = 8;
      material.uniforms.earthMap.value = image;
      redraw();
    }).catch((error: unknown) => console.warn('Using the bundled Earth base map.', error));
  }

  function update(camera: T.PerspectiveCamera, worldEye: T.Vector3, fixedFrame: T.Quaternion, light: T.Vector3, time: number, solarDistance = 149597870700) {
    rotation.copy(fixedFrame).invert();
    eye.copy(worldEye).applyQuaternion(rotation).divideScalar(EQUATOR);
    const uniforms = material.uniforms;
    uniforms.solarRadius.value = 695700000 / solarDistance;
    uniforms.eye.value.copy(eye);
    uniforms.localEye.value.copy(eye).multiplyScalar(EQUATOR).sub(padOrigin).applyQuaternion(padInverse);
    // Offset the analytic reference surface slightly so surveyed imagery can sit above it.
    uniforms.surfaceTerm.value = Math.max(1e-8, eye.x ** 2 + eye.z ** 2 + (eye.y / polarRatio) ** 2 - (1 - 2 / EQUATOR) ** 2);
    matrix.makeRotationFromQuaternion(camera.quaternion);
    uniforms.skyFrame.value.setFromMatrix4(matrix);
    matrix.makeRotationFromQuaternion(rotation.multiply(camera.quaternion));
    uniforms.viewFrame.value.setFromMatrix4(matrix);
    rotation.copy(fixedFrame).invert();
    uniforms.sun.value.copy(light).applyQuaternion(rotation);
    const tangent = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;

    uniforms.lens.value.set(tangent * camera.aspect, tangent);
    uniforms.depthFactor.value = 1 / Math.log2(camera.far + 1);
    uniforms.cloudDrift.value = time / 2_800_000;
  }

  return { mesh, update, texture, configure };
}
