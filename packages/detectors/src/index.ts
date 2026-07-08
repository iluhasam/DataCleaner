import type { Detector } from "@adc/shared";
import { emptyDetector } from "./detectors/empty";
import { exactDuplicateDetector } from "./detectors/exact-duplicate";
import { emailDetector } from "./detectors/email";

export { runDetectors } from "./engine";
export { emptyDetector } from "./detectors/empty";
export { exactDuplicateDetector } from "./detectors/exact-duplicate";
export { emailDetector } from "./detectors/email";
export { DISPOSABLE_DOMAINS, isDisposableDomain } from "./detectors/disposable-domains";

/** All deterministic detectors enabled in this iteration. */
export const ALL_DETECTORS: Detector[] = [
  emptyDetector,
  exactDuplicateDetector,
  emailDetector,
];
