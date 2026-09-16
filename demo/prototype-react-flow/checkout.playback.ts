import { createPlayback } from "./kit/playback";
import { checkoutScene } from "./checkout.scene";

// This scene already stores the built-in presentation fields. Other examples
// project unrelated domain state instead of adopting this shape.
export const checkoutPlayback = createPlayback(checkoutScene, { project: (frame) => frame.state });
export const { useSceneValue } = checkoutPlayback;
