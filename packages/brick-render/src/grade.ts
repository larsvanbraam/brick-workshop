import { Effect } from 'postprocessing';
import { Color, Uniform } from 'three';

/** How a finished picture is coloured: which way the dark and the light parts lean, and how strongly. */
export interface Grade {
  /** 1 leaves the colours as strong as they are. */
  saturation: number;
  /** 1 leaves the picture as hard as it is. */
  contrast: number;
  /** The tints of the shadows and of the highlights, each mixed in as far as `split`, from 0 to 1. */
  shadows: string;
  highlights: string;
  split: number;
  /** 1 leaves the picture as light as it is. */
  light: number;
}

const FRAGMENT = /* glsl */ `
  uniform float saturation;
  uniform float contrast;
  uniform float split;
  uniform float exposure;
  uniform vec3 shadows;
  uniform vec3 highlights;

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 color = sqrt(max(inputColor.rgb, 0.0));
    // Lighter without the whites running out: they are held where they are.
    color += color * (1.0 - min(color, 1.0)) * (exposure - 1.0);
    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(light), color, saturation);
    // An S through the middle grey, which stays where it is.
    color = mix(color, color * color * (3.0 - 2.0 * color), contrast - 1.0);
    color += (shadows - dot(shadows, vec3(0.333))) * split * (1.0 - smoothstep(0.0, 0.55, light));
    color += (highlights - dot(highlights, vec3(0.333))) * split * smoothstep(0.45, 1.0, light);
    color = clamp(color, 0.0, 1.0);
    outputColor = vec4(color * color, inputColor.a);
  }
`;

const other = new Color();

/**
 * Colours the picture like a poster, after tone mapping. It reads nothing but the pixel itself, so it
 * shares the tone mapping's pass and costs next to nothing.
 */
export class GradeEffect extends Effect {
  private readonly dark: Grade;
  private readonly sunny: Grade;

  /** `dark` is how it colours without the sun up, `sunny` with it high; the same all day without one. */
  constructor(dark: Grade, sunny: Grade = dark) {
    super('GradeEffect', FRAGMENT, {
      uniforms: new Map<string, Uniform>([
        ['saturation', new Uniform(1)],
        ['contrast', new Uniform(1)],
        ['split', new Uniform(0)],
        ['exposure', new Uniform(1)],
        ['shadows', new Uniform(new Color())],
        ['highlights', new Uniform(new Color())],
      ]),
    });
    this.dark = dark;
    this.sunny = sunny;
    this.setSun(0);
  }

  /** How far the sun is up, from 0 to 1. */
  setSun(sun: number) {
    const { dark, sunny } = this;
    const set = (name: string, key: 'saturation' | 'contrast' | 'split' | 'light') =>
      (this.uniforms.get(name)!.value = dark[key] + (sunny[key] - dark[key]) * sun);
    set('saturation', 'saturation');
    set('contrast', 'contrast');
    set('split', 'split');
    set('exposure', 'light');
    for (const key of ['shadows', 'highlights'] as const)
      this.uniforms
        .get(key)!
        .value.set(dark[key])
        .lerp(other.set(sunny[key]), sun)
        .convertLinearToSRGB();
  }
}
