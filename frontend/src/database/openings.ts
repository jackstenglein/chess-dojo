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
    lichessBracketsForCohort,
} from '@jackstenglein/chess-dojo-common/src/openings/config';

export {
    EDIT_TIME_FLUSH_MINUTES,
    EDIT_TIME_IDLE_CUTOFF_SECONDS,
    OPENING_SUGGESTIONS,
    getOpeningSuggestion,
    resolveSuggestionRequirement,
    type OpeningSuggestion,
    type OpeningSuggestionTask,
    type OpeningTrainingPlanLink,
} from '@jackstenglein/chess-dojo-common/src/openings/suggestions';

export {
    isOpeningsCorePlus,
    moveCapForUser,
} from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
