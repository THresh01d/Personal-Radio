import * as THREE from 'three';
import { createSpectrumLight, pitchPosition } from './musicLighting.js';

export function createSnowLayer(world, bands) {
    const count = 3600;
    const width = world.width * 2;
    const height = 13;
    const position = new Float32Array(count * 3);
    const flake = new Float32Array(count * 4);
    let seed = 592913;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
        // 深度与横向位置交错，降档只缩短同一批属性，仍留有远雪与少量近雪。
        const near = i % 31 === 0;
        const middle = i % 7 < 3;
        const x = (Math.floor(i / 2) * .61803398875 % 1 + random() * .003) % 1 * width * .5;
        const y = random() * height;
        const z = near ? 6 + random() * 6.8 : middle ? -7 + random() * 12.5 : -23 + random() * 15;
        const speed = near ? .75 + random() * .52 : middle ? .53 + random() * .47 : .35 + random() * .39;
        const variation = Math.pow(random(), 1.9);
        const size = near ? .077 + variation * .16 : middle ? .026 + variation * .078 : .019 + variation * .050;
        position.set([i % 2 ? x : -x, y, z], i * 3);
        flake.set([speed, size, random() * Math.PI * 2, random()], i * 4);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aFlake', new THREE.BufferAttribute(flake, 4));
    const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
            uTime: { value: 0 },
            uHeight: { value: 1 },
            uVolume: { value: new THREE.Vector2(width, height) },
            uBands: { value: bands },
        },
        vertexShader: `
            attribute vec4 aFlake;
            uniform float uTime, uHeight;
            uniform vec2 uVolume;
            uniform sampler2D uBands;
            varying float vAlpha, vFocus, vTilt, vShape, vMusic, vSpectrum;

            void main() {
                float falling = mod(position.y - uTime * aFlake.x, uVolume.y);
                float drift = sin(uTime * .61 + aFlake.z + falling * .43) * (.15 + aFlake.y * 2.2);
                float wind = uTime * (.42 + aFlake.x * .54) + drift;
                float x = mod(position.x + wind + uVolume.x * .5, uVolume.x) - uVolume.x * .5;
                float z = position.z + sin(uTime * .31 + aFlake.z) * aFlake.y * 2.5;
                vec4 view = modelViewMatrix * vec4(x, falling - 3.4, z, 1.0);
                gl_Position = projectionMatrix * view;

                float depth = max(-view.z, .1);
                float aperture = 1.0 - smoothstep(4.5, 11.5, depth);
                vec2 screen = gl_Position.xy / max(gl_Position.w, .1) * .5 + .5;
                vec3 light = texture2D(uBands, vec2(clamp(screen.x, 0.0, 1.0), .5)).rgb;
                float verticalFocus = smoothstep(.12, .32, screen.y) * (1.0 - smoothstep(.84, .98, screen.y));
                float textArea = (1.0 - smoothstep(.12, .28, abs(screen.x - .5)))
                    * (1.0 - smoothstep(.08, .21, abs(screen.y - .39)));
                // 按屏幕横向定位雪光，窄窗也能看清高低音。减淡歌词附近与贴近镜头的雪光。
                float focus = verticalFocus * (1.0 - textArea * .72) * (1.0 - aperture);
                vSpectrum = light.r * focus;
                vMusic = max(light.g, light.b * .72) * focus;
                float rawSize = uHeight * projectionMatrix[1][1] * .5 * aFlake.y / depth;
                gl_PointSize = clamp(rawSize * (1.0 + aperture * .54) * (1.0 + max(vMusic * .42, vSpectrum * .85)), 1.2, 39.0);
                vFocus = (1.0 - aperture) * smoothstep(2.4, 5.0, gl_PointSize);
                vTilt = aFlake.z + .32 * uTime;
                vShape = aFlake.w;

                float fadeY = smoothstep(.0, .65, falling) * (1.0 - smoothstep(12.25, 13.0, falling));
                float fadeX = 1.0 - smoothstep(.41, .5, abs(x) / uVolume.x);
                float depthFade = smoothstep(.9, 4.7, depth) * (1.0 - .56 * smoothstep(14.0, 41.0, depth));
                float softness = 1.0 - aperture * .50;
                vAlpha = min(1.0, (.24 + aFlake.w * .39 + max(vMusic * .76, vSpectrum * 1.10))
                    * depthFade * fadeX * fadeY * softness);
            }
        `,
        fragmentShader: `
            varying float vAlpha, vFocus, vTilt, vShape, vMusic, vSpectrum;

            void main() {
                vec2 p = gl_PointCoord * 2.0 - 1.0;
                vec2 axis = vec2(cos(vTilt), sin(vTilt));
                vec2 flake = vec2(dot(p, axis), dot(p, vec2(-axis.y, axis.x)));
                flake.y *= 1.12 + vShape * .48;
                float radius = length(flake);
                float airy = exp(-radius * radius * 3.3) * (1.0 - smoothstep(.43, 1.0, radius));
                float grain = length(flake + vec2(flake.y * .16, -.09)) + flake.x * flake.y * .24;
                float focused = 1.0 - smoothstep(.16, .67, grain);
                float alpha = mix(airy, focused, vFocus * .8) * vAlpha;
                if (alpha < .008) discard;
                vec3 color = mix(vec3(.68, .74, .80), vec3(.86, .89, .92), vShape);
                color = mix(color, vec3(.77, .89, 1.0), max(vMusic * .5, vSpectrum * .75));
                gl_FragColor = vec4(color, alpha);
            }
        `,
    });
    const points = new THREE.Points(geometry, material);
    points.name = 'snow-night-particles';
    points.frustumCulled = false;
    const packed = bands.image.data;
    const lightWidth = bands.image.width;
    let center = null;
    let pendingCenter = null;
    let missing = 0;
    let lighting = false;
    const spectrumLight = createSpectrumLight();

    function resetMelody() {
        center = pendingCenter = null;
        missing = 0;
        lighting = false;
        spectrumLight.reset();
        for (let i = 0; i < packed.length; i += 4) packed[i] = packed[i + 1] = packed[i + 2] = 0;
        bands.needsUpdate = true;
    }

    return {
        points,
        resetMelody,
        resize(height, ratio, budget) {
            material.uniforms.uHeight.value = height * ratio;
            geometry.setDrawRange(0, budget < 6000 ? 1400 : budget < 11000 ? 2400 : count);
        },
        update(time, active, pitch, seconds, spectrum) {
            material.uniforms.uTime.value = time;
            if (!active) {
                if (lighting) resetMelody();
                return;
            }
            lighting = true;
            const dt = Math.max(0, Math.min(.1, seconds));
            const position = pitchPosition(pitch);
            const next = position === null ? null : .16 + .68 * position;
            if (next === null) {
                missing += dt;
                pendingCenter = null;
                if (missing >= .075) center = null;
            } else {
                missing = 0;
                // 两帧接近才换落点，压住混音里单帧误识别和长音的小幅摇摆。
                if (center !== null && Math.abs(next - center) < .022) pendingCenter = null;
                else if (pendingCenter !== null && Math.abs(next - pendingCenter) < .022) {
                    center = (next + pendingCenter) * .5;
                    pendingCenter = null;
                } else pendingCenter = next;
            }
            spectrumLight.update(spectrum, dt, center === null);
            const attack = 1 - Math.exp(-dt * 30);
            const release = 1 - Math.exp(-dt * 18);
            const fade = Math.exp(-dt * 4.8);
            for (let i = 0; i < lightWidth; i++) {
                const index = i * 4;
                const position = i / (lightWidth - 1);
                const spectrumDistance = (position - spectrumLight.position) / .19;
                packed[index] = spectrumLight.strength * Math.exp(-spectrumDistance * spectrumDistance);
                const distance = (position - (center ?? 0)) / .062;
                const target = center === null ? 0 : Math.exp(-distance * distance);
                const before = packed[index + 1];
                const main = before + (target - before) * (target > before ? attack : release);
                // 主光跟上新音，离开落点的雪把余光慢慢散掉。复用同一张频谱纹理的绿、蓝通道。
                const trail = Math.max(packed[index + 2] * fade, (before - target) * .72);
                packed[index + 1] = main < .004 ? 0 : main;
                packed[index + 2] = trail < .008 ? 0 : trail;
            }
            bands.needsUpdate = true;
        },
    };
}
