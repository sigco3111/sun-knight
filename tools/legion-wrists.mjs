import { Vector3, Quaternion, MathUtils } from 'three';
import { splitWrist, separateRoll, key } from './hands.mjs';

export function setupForearms(limbs, pivot) {
  for (const limb of limbs) {
    limb.axis = new Vector3(...limb.hand.bone.getTranslation()).normalize();
    splitWrist(limb, pivot);
  }
}

// A rigid cuff follows the terminal helper, the rest of the bracer follows
// the smoothly interpolated axial twist. Bind-space height is monotonic here.
export function bindForearm(limb, y, fit, mix, share) {
  const { elbow, hand, twist } = limb;
  const h = fit.hand[1],
    e = fit.elbow[1];
  if (y < h + 0.012) return mix(hand, twist[2], MathUtils.smoothstep(y, h - 0.018, h + 0.012), share);
  const f = 3 * MathUtils.smoothstep(e - y, 0.008, e - h - 0.012);
  const chain = [elbow, ...twist];
  const i = Math.min(2, Math.floor(f));
  mix(chain[i], chain[i + 1], f - i, share);
}

// Run after shield fitting. A complete local hand quaternion is available
// when its dependent prop track is evaluated, including on idle and walk.
export function distributeRoll(doc, access, limbs, hero = false) {
  for (const clip of doc.getRoot().listAnimations())
    for (const l of limbs) {
      const channel = clip
        .listChannels()
        .find((c) => c.getTargetNode() === l.hand.bone && c.getTargetPath() === 'rotation');
      const sampler = channel.getSampler(),
        times = sampler.getInput();
      // On the player's scan the knuckles run diagonally. Share their
      // bind compensation between the elbow and the forearm roll helpers.
      const fore = clip
        .listChannels()
        .find((c) => c.getTargetNode() === l.elbow.bone && c.getTargetPath() === 'rotation')
        ?.getSampler()
        .getOutput();
      const upperRoll = new Quaternion().setFromAxisAngle(l.axis, 0.509);
      const parts = [[], [], []],
        bends = [];
      for (let i = 0; i < times.getCount(); i++) {
        const q = new Quaternion().fromArray(sampler.getOutput().getElement(i, [])).normalize();
        if (hero && l.sign < 0) {
          const f = new Quaternion().fromArray(fore.getElement(i, [])).multiply(upperRoll);
          fore.setElement(i, f.toArray());
          q.premultiply(new Quaternion().setFromAxisAngle(l.axis, 0.199));
        }
        const { roll, swing } = separateRoll(l.axis, q);
        key(bends, swing);
        for (let j = 0; j < 3; j++)
          key(parts[j], new Quaternion().setFromAxisAngle(l.axis, (roll * (j + 1)) / 3));
      }
      sampler.getOutput().setArray(new Float32Array(bends));
      for (let j = 0; j < 3; j++) {
        const s = doc
          .createAnimationSampler()
          .setInput(times)
          .setOutput(access('VEC4', new Float32Array(parts[j])));
        clip
          .addSampler(s)
          .addChannel(
            doc
              .createAnimationChannel()
              .setSampler(s)
              .setTargetNode(l.twist[j].bone)
              .setTargetPath('rotation'),
          );
      }
    }
}
