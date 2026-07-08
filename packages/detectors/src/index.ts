import type { Detector } from "@adc/shared";
import { emptyDetector } from "./detectors/empty";
import { exactDuplicateDetector } from "./detectors/exact-duplicate";
import { emailDetector } from "./detectors/email";
import { whitespaceDetector } from "./detectors/whitespace";
import { phoneDetector } from "./detectors/phone";
import { numberDetector } from "./detectors/number";

export { runDetectors } from "./engine";
export { emptyDetector } from "./detectors/empty";
export { exactDuplicateDetector } from "./detectors/exact-duplicate";
export { emailDetector } from "./detectors/email";
export { whitespaceDetector } from "./detectors/whitespace";
export { phoneDetector } from "./detectors/phone";
export { numberDetector } from "./detectors/number";
export { DISPOSABLE_DOMAINS, isDisposableDomain } from "./detectors/disposable-domains";
export * from "./routing";

/** All deterministic detectors enabled so far. */
export const ALL_DETECTORS: Detector[] = [
  emptyDetector,
  exactDuplicateDetector,
  emailDetector,
  whitespaceDetector,
  phoneDetector,
  numberDetector,
];
