import { createSm2Module } from './sm2';
import { SrsModule } from './types';

export type { SrsCard, SrsModule, SrsRating } from './types';
export { createSm2Module, SM2_DEFAULT_EASE, SM2_MIN_EASE } from './sm2';

/** Default Openings SRS implementation (SM-2). */
export const defaultSrsModule: SrsModule = createSm2Module();
