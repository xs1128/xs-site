import { Color, Vector3 } from 'three';
import type { LineBasicMaterial, MeshPhongMaterial } from 'three';

const WAVE_AT = 0.35;
const WAVE_SECONDS = 1.7;
const SKY_AT = 1.3;
const SKY_SECONDS = 1.9;
const END = SKY_AT + SKY_SECONDS;
/* Well past the edge of the sea, so its torn rim ends up beyond the horizon. */
const FAR = 4000;
const SKY_TOP = 1.6;
const FACE_GLOW = 0.55;
const EDGE_COLOR = new Color('#fbf3e4');

const ramp = (from: number, seconds: number, t: number) =>
  Math.min(1, Math.max(0, (t - from) / seconds));
const smooth = (t: number) => t * t * (3 - 2 * t);

/* The intro. Until `begin` the scene holds still as the paper theatre, matching
   the skeleton above it. Then paint spreads from the cube over the sea, soaks up
   into the sky, and leaves the real thing behind. */
export class Ignition {
  /** x: radius of the paint on the sea, y: its height in the sky, z: 1 once done. */
  readonly uniform = { value: new Vector3(-1, -1, 0) };
  /** Runs once, when the paint leaves the cube. */
  onWave: (() => void) | null = null;
  private seconds = -1;

  get hasBegun() {
    return this.seconds >= 0;
  }

  get isRunning() {
    return this.hasBegun && this.seconds < END;
  }

  /** 0 for the opening close-up, 1 for the final view. */
  get pullBack() {
    return smooth(ramp(0.15, END - 0.15, this.seconds));
  }

  /** Paper is brighter than the glow threshold, so glow waits until it is gone. */
  get glow() {
    return smooth(ramp(END - 0.8, 0.8, this.seconds));
  }

  /** 0 to 1 as the embers fly out of the cube. */
  get embers() {
    return 1 - Math.pow(1 - ramp(WAVE_AT, 1.8, this.seconds), 3);
  }

  light(faces: MeshPhongMaterial[], wire: LineBasicMaterial) {
    // The labels wait for the paper to go, then start a little too bright.
    const shown = smooth(ramp(2.1, 0.7, this.seconds));
    const surge = shown * (1 - smooth(ramp(2.6, 0.6, this.seconds)));
    for (const face of faces) {
      face.emissiveIntensity = FACE_GLOW * (shown + surge);
      face.color.setScalar(shown);
    }
    const edges = 1 - smooth(ramp(0.3, 1.1, this.seconds));
    wire.visible = edges > 0.001;
    wire.opacity = edges * 0.55;
    wire.color.copy(EDGE_COLOR);
  }

  /** Opacity of the cube's awake face. */
  get face() {
    return 1 - smooth(ramp(1.8, 0.45, this.seconds));
  }

  /** How open its eyes are. */
  get blink() {
    const shut = (at: number) =>
      Math.max(0, 1 - Math.abs(this.seconds - at) / 0.09);
    return 1 - 0.92 * Math.max(shut(0.75), shut(1.0), shut(1.9));
  }

  begin() {
    if (!this.hasBegun) this.seconds = 0;
  }

  /** Back to the paper picture, for another showing. */
  rewind() {
    this.seconds = -1;
    this.uniform.value.set(-1, -1, 0);
  }

  /** Straight to the end, for reduced motion. */
  finish() {
    this.seconds = END;
    this.write();
  }

  advance(delta: number) {
    if (!this.isRunning) return;
    const before = this.seconds;
    this.seconds += Math.min(delta, 0.25);
    if (before < WAVE_AT && this.seconds >= WAVE_AT) this.onWave?.();
    this.write();
  }

  private write() {
    // Distance shrinks on screen, so an even sweep needs exponential speed.
    const wave = ramp(WAVE_AT, WAVE_SECONDS, this.seconds);
    this.uniform.value.set(
      wave > 0 ? 0.5 * (Math.pow(FAR * 2, wave) - 1) : -1,
      ramp(SKY_AT, SKY_SECONDS, this.seconds) * (SKY_TOP + 0.2) - 0.2,
      this.isRunning ? 0 : 1,
    );
  }
}
