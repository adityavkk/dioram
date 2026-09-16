import { createPlayback } from "../kit/playback";
import { quorumScene, quorumMotion } from "./quorum.scene";
export const quorumPlayback = createPlayback(quorumScene, { project: quorumMotion });
