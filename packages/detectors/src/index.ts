import type { Detector } from "@adc/shared";
import { emptyDetector } from "./detectors/empty";
import { exactDuplicateDetector } from "./detectors/exact-duplicate";
import { emailDetector } from "./detectors/email";
import { whitespaceDetector } from "./detectors/whitespace";
import { phoneDetector } from "./detectors/phone";
import { numberDetector } from "./detectors/number";
import { dateDetector } from "./detectors/date";
import { fuzzyDuplicateDetector } from "./detectors/fuzzy-duplicate";

export { runDetectors, type DetectResult } from "./engine";
export { emptyDetector } from "./detectors/empty";
export { exactDuplicateDetector } from "./detectors/exact-duplicate";
export { emailDetector } from "./detectors/email";
export { whitespaceDetector } from "./detectors/whitespace";
export { phoneDetector } from "./detectors/phone";
export { numberDetector } from "./detectors/number";
export { dateDetector } from "./detectors/date";
export { fuzzyDuplicateDetector } from "./detectors/fuzzy-duplicate";
export { DISPOSABLE_DOMAINS, isDisposableDomain } from "./detectors/disposable-domains";
export { jaroWinkler } from "./similarity";
export * from "./routing";

/** All deterministic detectors enabled so far. */
export const ALL_DETECTORS: Detector[] = [
  emptyDetector,
  exactDuplicateDetector,
  emailDetector,
  whitespaceDetector,
  phoneDetector,
  numberDetector,
  dateDetector,
  fuzzyDuplicateDetector,
];
