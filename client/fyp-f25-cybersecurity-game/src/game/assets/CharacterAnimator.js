// ============================================================
// CharacterAnimator.js — idle / walk / run blending for a rigged
// CC0 character. All three clips play at once; their weights come
// from locomotionWeights() (pure, tested) and the walk / run clips
// speed up or slow down with the character so feet do not slide.
// ============================================================

import * as THREE from "three";
import { locomotionWeights, playbackRate } from "../systems/animationBlend";

/** Default speeds (m/s, at the fitted height) of the walk / run clips; the manifest can override per model. */
export const CLIP_SPEED = { walk: 2.6, run: 6.2 };

export default class CharacterAnimator {
  /**
   * @param {THREE.Object3D} object a cloneModel() holder
   * @param {{ walk: number, run: number }} anchors game speeds where walk / run are fully on
   */
  constructor(object, anchors) {
    this.anchors = anchors;
    this.clipSpeed = object.userData.clipSpeed ?? CLIP_SPEED;
    this.mixer = new THREE.AnimationMixer(object);
    const clips = object.userData.animations ?? [];
    const action = (name) => {
      const clip = THREE.AnimationClip.findByName(clips, name);
      if (!clip) return null;
      const a = this.mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(0);
      return a;
    };
    this.idle = action("idle");
    this.walk = action("walk");
    this.run = action("sprint");
    // Randomise the start so a crowd does not walk in step.
    const t = Math.random() * 2;
    for (const a of [this.idle, this.walk, this.run]) if (a) a.time = t % a.getClip().duration;
  }

  get ok() {
    return Boolean(this.idle && this.walk);
  }

  /** @param {number} dt seconds @param {number} speed m/s */
  update(dt, speed) {
    const w = locomotionWeights(speed, this.anchors);
    // Without a run clip, walking covers the whole range.
    const run = this.run ?? this.walk;
    this.idle?.setEffectiveWeight(w.idle);
    if (run === this.walk) {
      this.walk?.setEffectiveWeight(w.walk + w.run);
    } else {
      this.walk?.setEffectiveWeight(w.walk);
      run?.setEffectiveWeight(w.run);
    }
    this.walk?.setEffectiveTimeScale(playbackRate(speed, this.clipSpeed.walk));
    this.run?.setEffectiveTimeScale(playbackRate(speed, this.clipSpeed.run));
    this.mixer.update(dt);
  }

  destroy() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
