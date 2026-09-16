import { createPlayback } from "../kit/playback";
import { retryScene, retryMotion } from "./retry.scene";
export const retryPlayback = createPlayback(retryScene, { project: retryMotion });
