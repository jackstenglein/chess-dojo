import { z } from 'zod';
import { Event } from '../database/event';
import { SubscriptionTier } from '../database/user';

/** The S3 key of a sample live class recording which users can watch for free. */
export const SAMPLE_LIVE_CLASS_S3_KEY = 'LECTURE/calculation-1000/2026-03-15';

/** Matches the S3 key of a live class recording. */
const S3_LIVE_CLASS_KEY_REGEX = new RegExp(
    `^(${SubscriptionTier.GameReview}|${SubscriptionTier.Lecture})/`,
);

/** Verifies the type of a request to get a recording. */
export const getRecordingRequestSchema = z.object({
    /** The S3 key of the recording to get. */
    s3Key: z.string().regex(S3_LIVE_CLASS_KEY_REGEX),
});

/** A request to get a recording. */
export type GetRecordingRequest = z.infer<typeof getRecordingRequestSchema>;

/** The data for a live class. */
export interface LiveClass {
    /** The type of the class and the partition key of the DynamoDB table. */
    type: SubscriptionTier.GameReview | SubscriptionTier.Lecture;
    /** The id of the class and the range key of the DynamoDB table. */
    id: string;
    /** The name of the class. */
    name: string;
    /** The cohort range of the class. */
    cohortRange: string;
    /** The tags of the class. */
    tags?: string[];
    /** The teacher of the class. */
    teacher?: string;
    /** The description of the class. */
    description: string;
    /** The cover image URL of the class. */
    imageUrl?: string;
    /** The recordings of the class. */
    recordings: LiveClassRecording[];
    /** The homework for classes that are not recorded yet, soonest first. Output only. */
    upcomingHomework?: LiveClassHomeworkSummary[];
    /** The coaches of the class. Output only, and only for admins and the coaches themselves. */
    coaches?: LiveClassCoach[];
    /** The unified workshop course id, when this LECTURE class is linked to a course. */
    courseId?: string;
    /** Paid tiers that unlock the linked course. Output only. */
    includedTiers?: string[];
    /** Whether free users can buy the linked course. Output only. */
    availableForFreeUsers?: boolean;
    /** Whether an a la carte purchase of the linked course includes live meetings. Output only. */
    purchaseIncludesLiveMeetings?: boolean;
    /** Whether the linked course is listed on the live-classes pages. Output only. */
    showOnLiveClassesPage?: boolean;
    /** Google Meet names used to match recordings. */
    googleMeetNames?: string[];
    /** Google Meet ids used to match recordings. */
    googleMeetIds?: string[];
    /** S3 folder for this class's recordings. */
    awsS3Folder?: string;
    /** YouTube playlist that receives new recordings. */
    playlistId?: string;
}

/** The partition key of the coaches items in the live classes DynamoDB table. */
export const LIVE_CLASS_COACHES_TYPE = 'LIVE_CLASS_COACHES';

/** Verifies the type of a request to set the coaches of a live class. */
export const setLiveClassCoachesRequestSchema = z.object({
    /** The id of the live class. */
    classId: z.string().min(1),
    /** The members who can manage the class. Replaces the existing coaches. */
    coaches: z
        .array(
            z.object({
                /** The coach's username. */
                username: z.string().min(1),
                /** The coach's display name when they were added. */
                displayName: z.string(),
            }),
        )
        .max(10),
});

/** A request to set the coaches of a live class. */
export type SetLiveClassCoachesRequest = z.infer<typeof setLiveClassCoachesRequestSchema>;

/** A member who can manage a live class. */
export type LiveClassCoach = SetLiveClassCoachesRequest['coaches'][number];

/** The coaches of a single live class. */
export interface LiveClassCoaches {
    /** The partition key of the DynamoDB table. */
    type: typeof LIVE_CLASS_COACHES_TYPE;
    /** The id of the live class and the range key of the DynamoDB table. */
    id: string;
    /** The members who can manage the class. */
    coaches: LiveClassCoach[];
}

/**
 * Returns true if the user can manage the homework of a class: admins can for every class,
 * and coaches for the classes they are assigned to.
 * @param user The user to check.
 * @param coaches The coaches of the class.
 */
export function canManageLiveClass(
    user: { username: string; isAdmin?: boolean } | undefined,
    coaches: LiveClassCoach[] | undefined,
): boolean {
    return !!user && (!!user.isAdmin || !!coaches?.some((c) => c.username === user.username));
}

/** The partition key of homework items in the live classes DynamoDB table. */
export const LIVE_CLASS_HOMEWORK_TYPE = 'LIVE_CLASS_HOMEWORK';

/** The homework reviewed in a single live class recording. */
export interface LiveClassHomework {
    /** The partition key of the DynamoDB table. */
    type: typeof LIVE_CLASS_HOMEWORK_TYPE;
    /** The range key of the DynamoDB table. See getLiveClassHomeworkId. */
    id: string;
    /** The name of the homework, which is also its file name without the extension. */
    name: string;
    /** The PGN of the homework, with one game per position. */
    pgn: string;
    /** The date the homework was last saved, in ISO 8601. */
    updatedAt: string;
}

/** The homework of a class, without its PGN, which is fetched separately. */
export interface LiveClassHomeworkSummary {
    /** The name of the homework. */
    name: string;
    /** The date of the class it was set for, as YYYY-MM-DD. */
    date: string;
}

/**
 * Returns the id of the homework for a class on a given date.
 * @param classId The id of the live class.
 * @param date The date of the class.
 */
export function getLiveClassHomeworkId(classId: string, date: string): string {
    return `${classId}/${date}`;
}

/** Verifies the type of a request to get the homework for a recording. */
export const getLiveClassHomeworkRequestSchema = z.object({
    /** The id of the live class. */
    classId: z.string().min(1),
    /** The date of the recording, as YYYY-MM-DD. */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** A request to get the homework for a recording. */
export type GetLiveClassHomeworkRequest = z.infer<typeof getLiveClassHomeworkRequestSchema>;

/** Verifies the type of a request to set the homework for a recording. */
export const setLiveClassHomeworkRequestSchema = getLiveClassHomeworkRequestSchema.extend({
    /** The name of the homework. */
    name: z.string().trim().min(1).max(100),
    /** The PGN of the homework. DynamoDB items are limited to 400 KB. */
    pgn: z
        .string()
        .max(200_000)
        .regex(/^\s*\[\w+ "/, 'PGN must start with a header'),
});

/** A request to set the homework for a recording. */
export type SetLiveClassHomeworkRequest = z.infer<typeof setLiveClassHomeworkRequestSchema>;

/** A single recording for a livve class. */
export interface LiveClassRecording {
    /** The date of the recording. */
    date: string;
    /** The S3 key of the recording. */
    s3Key: string;
    /** The url of the recording, if it is not saved in S3. */
    url?: string;
    /** The title of the recording. */
    title?: string;
    /** The description of the recording. */
    description?: string;
    /** The duration of the recording in seconds. */
    durationSeconds?: number;
    /**
     * The homework reviewed in the recording. Output only; the PGN is fetched separately. The
     * date is only included if the class took place on another day than the homework was set for.
     */
    homework?: Pick<LiveClassHomeworkSummary, 'name'> & Partial<LiveClassHomeworkSummary>;
}

/** The partition key of the play counters in the live classes DynamoDB table. */
export const RECORDING_VIEWS_TYPE = 'RECORDING_VIEWS';

/** Counts how often a recording saved in S3 was played on the site. */
export interface RecordingViews {
    /** The partition key of the DynamoDB table. */
    type: typeof RECORDING_VIEWS_TYPE;
    /** The S3 key of the recording and the range key of the DynamoDB table. */
    id: string;
    /** The number of times the recording was opened. */
    views: number;
    /** The date the recording was first counted, in ISO 8601. */
    firstViewedAt: string;
}

/** The partition key of the monthly play counters in the live classes DynamoDB table. */
export const RECORDING_MONTH_VIEWS_TYPE = 'RECORDING_MONTH_VIEWS';

/** Counts how often, and by whom, a recording was opened on the site in a single month. */
export interface RecordingMonthViews {
    /** The partition key of the DynamoDB table. */
    type: typeof RECORDING_MONTH_VIEWS_TYPE;
    /** The range key of the DynamoDB table. See getRecordingMonthViewsId. */
    id: string;
    /** The number of times the recording was opened. */
    views: number;
    /** The usernames of the members who opened it. Missing if they were all signed out. */
    viewers?: Set<string>;
    /** The date of the first view in the month, in ISO 8601. */
    firstViewedAt: string;
}

/**
 * Returns the id of the monthly play counter of a recording.
 * @param month The month in the form 2026-01.
 * @param s3Key The S3 key of the recording.
 */
export function getRecordingMonthViewsId(month: string, s3Key: string): string {
    return `${month}/${s3Key}`;
}

/** How often live classes were opened on the site, and by how many different members. */
export interface LiveClassOpens {
    /** The number of different members, over all months. */
    viewers: number;
    /** The views and the number of different members of each month, oldest first. */
    months: { month: string; views: number; viewers: number }[];
}

/** The views of a single live class recording. */
export interface LiveClassRecordingViews {
    /** The date of the recording. */
    date: string;
    /** The title of the recording. */
    title?: string;
    /** The number of views, or undefined if YouTube did not return a count. */
    views?: number;
    /** The number of different members who opened the recording on the site. */
    viewers: number;
}

/** The views of every recording in a live class. */
export interface LiveClassViews
    extends Pick<LiveClass, 'type' | 'id' | 'name' | 'teacher'>, LiveClassOpens {
    /** The views of each recording. */
    recordings: LiveClassRecordingViews[];
}

/** The response from a request to get the live class views. */
export interface GetLiveClassViewsResponse {
    /** The views of every live class. */
    classes: LiveClassViews[];
    /** Whether the YouTube view counts could be loaded. */
    youtubeAvailable: boolean;
    /** The date plays on the site were first counted, in ISO 8601. */
    siteViewsSince?: string;
    /** Every class together. A member who opened several classes counts once. */
    all: LiveClassOpens;
    /** Every class of each type together. */
    byType: Record<LiveClass['type'], LiveClassOpens>;
    /** The date months and members were first counted, in ISO 8601. */
    opensSince?: string;
}

/** A cohort of users in the Game & Profile Review tier. */
export interface GameReviewCohort {
    /** The primary key of the DynamoDB table. Always GAME_REVIEW_COHORT. */
    type: 'GAME_REVIEW_COHORT';
    /** The id of the game review cohort. */
    id: string;
    /** The name of the game review cohort. */
    name: string;
    /** The discord channel ID for the cohort. */
    discordChannelId: string;
    /** The members of the cohort. */
    members: Record<string, GameReviewCohortMember>;
    /** Optional Dojo usernames of senseis to include on the cohort's group scoreboard. */
    senseis?: string[];
    /** The id of the calendar event for the peer review session. */
    peerReviewEventId: string;
    /** The peer review event. Output only, will not be saved to the database. */
    peerReviewEvent?: Event;
    /** The id of the calendar event for the sensei review session. */
    senseiReviewEventId: string;
    /** The sensei review event. Output only, will not be saved to the database. */
    senseiReviewEvent?: Event;
    /** The date the queue order of a member was last reset. */
    queueLastResetAt?: string;
}

/** Verifies the shape of a GameReviewCohortMember. */
const gameReviewCohortMemberSchema = z.object({
    /** The username of the member. */
    username: z.string(),
    /** The display name of the member. */
    displayName: z.string(),
    /** The date the member joined the queue. */
    queueDate: z.string().nullish(),
    /** Whether the user's queue position is paused. */
    paused: z.boolean().optional(),
    /** The member's dojo cohort. Output only, enriched by the backend. */
    dojoCohort: z.string().optional(),
});

/** A member of a game review cohort. */
export type GameReviewCohortMember = z.infer<typeof gameReviewCohortMemberSchema>;

/** Verifies the type of a request to get a game review cohort. */
export const getGameReviewCohortRequestSchema = z.object({
    /** The id of the cohort to get. */
    id: z.string(),
});

/** A request to get a game review cohort. */
export type GetGameReviewCohortRequest = z.infer<typeof getGameReviewCohortRequestSchema>;

/** Verifies the type of a ResetQueueDate request. */
export const resetQueueDateRequestSchema = z.object({
    /** The id of the game review cohort the user is in. */
    id: z.string(),
    /** The username of the user to reset the queue date for. */
    username: z.string(),
});

/**
 * A request to reset the game review queue date for a given user. The user's queue
 * date will be set to the current date.
 */
export type ResetQueueDateRequest = z.infer<typeof resetQueueDateRequestSchema>;

/** Verifies the type of a PauseQueueDate request. */
export const pauseQueueDateRequestSchema = z.object({
    /** The id of the game review cohort the user is in. */
    id: z.string(),
    /** The username of the user to pause/unpause the queue date for. */
    username: z.string(),
    /** Whether the user should be paused or unpaused. */
    pause: z.boolean(),
});

/**
 * A request to pause/unpause the game review queue date for a given user. If paused, the
 * user will be skipped over in the queue, but will maintain their queue date when they
 * unpause.
 */
export type PauseQueueDateRequest = z.infer<typeof pauseQueueDateRequestSchema>;

/** Verifies the type of a SetGameReviewCohorts request. */
export const setGameReviewCohortsRequestSchema = z.object({
    gameReviewCohorts: z
        .object({
            /** The id of the game review cohort. Not included for new cohorts. */
            id: z.string().optional(),
            /** The name of the game review cohort. */
            name: z.string(),
            /** The discord channel ID for the cohort. Not included for new cohorts. */
            discordChannelId: z.string().optional(),
            /** The members of the cohort. */
            members: z.record(z.string(), gameReviewCohortMemberSchema),
            /** Optional Dojo usernames of senseis to include on the cohort's group scoreboard. */
            senseis: z.string().array().optional(),
            /**
             * The id of the calendar event for the peer review session. Not included
             * for new cohorts or if a new peer review event is being created.
             */
            peerReviewEventId: z.string().optional(),
            /**
             * The recurrence rule for the peer review session. Required if peerReviewEventId
             * is not included.
             */
            peerReviewRrule: z.string().optional(),
            /**
             * The Google Meet URL for the peer review session. Required if peerReviewEventId
             * is not included.
             */
            peerReviewGoogleMeetUrl: z.string().optional(),
            /**
             * The id of the calendar event for the sensei review session. Not included
             * for new cohorts or if a new sensei review event is being created.
             */
            senseiReviewEventId: z.string().optional(),
            /**
             * The recurrence rule for the sensei review session. Required if senseiReviewEventId
             * is not included.
             */
            senseiReviewRrule: z.string().optional(),
            /**
             * The Google Meet URL for the sensei review session. Required if senseiReviewEventId
             * is not included.
             */
            senseiReviewGoogleMeetUrl: z.string().optional(),
        })
        .array(),
});

/** A request to set the game review cohorts. */
export type SetGameReviewCohortsRequest = z.infer<typeof setGameReviewCohortsRequestSchema>;
