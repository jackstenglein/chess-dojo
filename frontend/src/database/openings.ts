/**
 * Frontend re-exports for Openings types from common.
 */
export {
    OpeningAccessRole,
    OpeningCallerRole,
    OpeningColor,
    OpeningVisibility,
    ignoredGapKey,
    ownerColorKey,
    repertoireShareKey,
    srsPartitionKey,
    type OpeningCoverageOverrides,
    type OpeningCoverageSummary,
    type OpeningProvenance,
    type OpeningRepertoire,
    type OpeningRepertoireSummary,
    type OpeningShare,
    type OpeningSrsCard,
} from '@jackstenglein/chess-dojo-common/src/openings/database';

export type {
    CompleteOpeningSessionRequest,
    CompareOpeningsRequest,
    CreateOpeningRepertoireRequest,
    FromCourseRequest,
    FromGameRequest,
    OpeningBudgetResponse,
    OpeningRepertoireListResponse,
    OpeningRepertoireResponse,
    OpeningSrsRating,
    OpeningSrsReviewItem,
    OpeningSrsReviewRequest,
    ShareOpeningRepertoireRequest,
    UpdateIgnoredGapsRequest,
    UpdateOpeningRepertoireRequest,
} from '@jackstenglein/chess-dojo-common/src/openings/api';

export {
    FREE_MOVE_CAP_PER_COLOR,
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    coverageMaxPlyForCohort,
    lichessBracketsForCohort,
} from '@jackstenglein/chess-dojo-common/src/openings/config';

export {
    isOpeningsCorePlus,
    moveCapForUser,
} from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
