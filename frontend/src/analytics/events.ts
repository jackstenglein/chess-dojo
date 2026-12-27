import {
    getSubscriptionStatus,
    getSubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import ReactGA from 'react-ga4';
import { User } from '../database/user';
import { GA_MEASUREMENT_ID } from './gaSession';
import {
    INTERNAL_TRAFFIC_TYPE,
    internalTrafficParam,
    rememberInternalTraffic,
} from './internalTraffic';

export enum EventType {
    // API events
    ApiRequest = 'api_request',

    // Auth events
    Login = 'login',
    Logout = 'logout',
    Signup = 'signup',
    SignupConfirm = 'signup_confirm',
    ForgotPassword = 'forgot_password',
    ForgotPasswordConfirm = 'forgot_password_confirm',

    // Profile actions
    CreateProfile = 'create_profile',
    EditProfile = 'edit_profile',
    Graduate = 'graduate',
    DownloadGradBox = 'download_grad_box',
    UpdateProgress = 'update_progress',
    UpdateTimeline = 'update_timeline',
    ResetProgress = 'reset_progress',
    CreateNondojoTask = 'create_nondojo_task',
    EditNondojoTask = 'edit_nondojo_task',
    DeleteNondojoTask = 'delete_nondojo_task',
    CreateCustomPlan = 'create_custom_plan',
    DeleteCustomPlan = 'delete_custom_plan',
    SwitchTrainingPlan = 'switch_training_plan',
    ViewTaskDetails = 'view_task_details',
    OpenProgramTips = 'open_program_tips',

    // Game actions
    SubmitGame = 'submit_game',
    UpdateGame = 'update_game',
    DeleteGame = 'delete_game',
    SearchGames = 'search_games',

    // Calendar actions
    SetAvailability = 'set_availability',
    BookAvailability = 'book_availability',
    BookCoaching = 'book_coaching',
    CancelMeeting = 'cancel_meeting',

    // Material actions
    CreateSparringLink = 'create_sparring_link',
    CopyFen = 'copy_fen',

    // World Championship prediction contest
    WcPickStart = 'wc_pick_start',
    WcPickStep = 'wc_pick_step',
    WcPredictionSubmit = 'wc_prediction_submit',
    WcShare = 'wc_share',
    WcOfferClick = 'wc_offer_click',

    // Dojo Wrapped and the postmortem share card
    PostmortemShare = 'postmortem_share',
    WrappedOpen = 'wrapped_open',
    WrappedComplete = 'wrapped_complete',
    WrappedEntryClick = 'wrapped_entry_click',

    // Dojo Rush landing page
    RushDemoStart = 'rush_demo_start',
    RushDemoFinish = 'rush_demo_finish',
    RushDemoReview = 'rush_demo_review',
    RushDemoUnlock = 'rush_demo_unlock',
    RushDemoCodeCopy = 'rush_demo_code_copy',
    RushDemoLeadStart = 'rush_demo_lead_start',
    RushDemoLead = 'rush_demo_lead',
    RushDemoOfferClick = 'rush_demo_offer_click',
    RushDemoShare = 'rush_demo_share',

    // Tactics Forger landing page (/tactics)
    TacticsTestStart = 'tactics_test_start',
    TacticsTestFinish = 'tactics_test_finish',
    TacticsTestCodeCopy = 'tactics_test_code_copy',
    TacticsTestLeadStart = 'tactics_test_lead_start',
    TacticsTestLead = 'tactics_test_lead',
    TacticsTestOfferClick = 'tactics_test_offer_click',
    TacticsTestReview = 'tactics_test_review',

    // Class landing page
    ClassLead = 'class_lead',
    VideoStart = 'video_start',
    VideoProgress = 'video_progress',
    VideoComplete = 'video_complete',
    ViewItemList = 'view_item_list',
    SelectItem = 'select_item',

    // January Starter Cohort promotion
    JanuaryView = 'january_view',
    JanuaryCta = 'january_cta',

    // Upsell
    ViewUpsellDialog = 'view_upsell_dialog',

    // Error events
    ErrorBoundary = 'error_boundary',
    PgnErrorBoundary = 'pgn_error_boundary',

    // Directory actions
    CreateDirectory = 'create_directory',
    UpdateDirectory = 'update_directory',
    DeleteDirectory = 'delete_directory',
    AddDirectoryItems = 'add_directory_items',
    RemoveDirectoryItems = 'remove_directory_items',
    MoveDirectoryItems = 'move_directory_items',

    // Openings actions
    CreateOpeningRepertoire = 'create_opening_repertoire',
    UpdateOpeningRepertoire = 'update_opening_repertoire',
    OpeningDrillComplete = 'opening_drill_complete',
    OpeningAddFromGame = 'opening_add_from_game',
    OpeningFromCourse = 'opening_from_course',
    OpeningImportPgn = 'opening_import_pgn',

    /** Signifies a user has begun a checkout. */
    BeginCheckout = 'begin_checkout',
}

export function trackEvent(type: EventType, params?: unknown) {
    ReactGA.event(type, params);
}

/** Sets the GA user id. The value is the internal username, never an email address. */
export function setAnalyticsUserId(userId: string) {
    ReactGA.set({ userId });
    // A second config would otherwise count another page view.
    ReactGA.gtag('config', GA_MEASUREMENT_ID, {
        user_id: userId,
        send_page_view: false,
        ...internalTrafficParam(),
    });
}

export function setUserProperties(user: User) {
    rememberInternalTraffic(user.isAdmin);
    setAnalyticsUserId(user.username);
    if (user.isAdmin) {
        ReactGA.gtag('set', 'traffic_type', INTERNAL_TRAFFIC_TYPE);
    }
    ReactGA.gtag('set', 'user_properties', {
        username: user.username,
        dojo_cohort: user.dojoCohort,
        subscription_status: getSubscriptionStatus(user),
        subscription_tier: getSubscriptionTier(user),
    });
}
