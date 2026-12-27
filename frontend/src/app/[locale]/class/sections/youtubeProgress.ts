export interface YoutubeUpdate {
    playerState?: number;
    currentTime?: number;
    duration?: number;
}

export interface VideoTrackingState {
    started: boolean;
    completed: boolean;
    sentMilestones: number[];
}

export interface VideoTrackingEvent {
    name: 'video_start' | 'video_progress' | 'video_complete';
    params: { video_title: string; video_percent: number };
}

const MILESTONES = [25, 50, 75];

export function initialVideoTrackingState(): VideoTrackingState {
    return { started: false, completed: false, sentMilestones: [] };
}

/** Reads a YouTube widget postMessage. Messages for another player are ignored. */
export function parseYoutubeMessage(data: unknown, playerId: string): YoutubeUpdate | undefined {
    let message: unknown = data;
    if (typeof data === 'string') {
        try {
            message = JSON.parse(data) as unknown;
        } catch {
            return undefined;
        }
    }
    if (!message || typeof message !== 'object') {
        return undefined;
    }

    const record = message as { event?: unknown; id?: unknown; info?: unknown; channel?: unknown };
    if (record.channel !== undefined && record.channel !== 'widget') {
        return undefined;
    }
    if (record.id !== undefined && (typeof record.id !== 'string' || record.id !== playerId)) {
        return undefined;
    }

    if (record.event === 'onStateChange' && typeof record.info === 'number') {
        return { playerState: record.info };
    }

    if (record.event !== 'infoDelivery' && record.event !== 'initialDelivery') {
        return undefined;
    }
    if (!record.info || typeof record.info !== 'object') {
        return undefined;
    }

    const info = record.info as {
        currentTime?: unknown;
        duration?: unknown;
        playerState?: unknown;
    };
    return {
        currentTime: typeof info.currentTime === 'number' ? info.currentTime : undefined,
        duration: typeof info.duration === 'number' ? info.duration : undefined,
        playerState: typeof info.playerState === 'number' ? info.playerState : undefined,
    };
}

/**
 * Turns player updates into the funnel events. Start and each milestone fire once,
 * even if a seek jumps over 25/50/75.
 */
export function applyYoutubeUpdate(
    state: VideoTrackingState,
    update: YoutubeUpdate,
    title: string,
): { state: VideoTrackingState; events: VideoTrackingEvent[] } {
    const next: VideoTrackingState = {
        started: state.started,
        completed: state.completed,
        sentMilestones: [...state.sentMilestones],
    };
    const events: VideoTrackingEvent[] = [];

    if (!next.started && update.playerState === 1) {
        next.started = true;
        events.push({ name: 'video_start', params: { video_title: title, video_percent: 0 } });
    }

    if (update.duration && update.duration > 0 && update.currentTime !== undefined) {
        const percent = (update.currentTime / update.duration) * 100;
        for (const milestone of MILESTONES) {
            if (percent < milestone || next.sentMilestones.includes(milestone)) {
                continue;
            }
            next.sentMilestones.push(milestone);
            events.push({
                name: 'video_progress',
                params: { video_title: title, video_percent: milestone },
            });
        }
    }

    if (!next.completed && update.playerState === 0) {
        next.completed = true;
        events.push({
            name: 'video_complete',
            params: { video_title: title, video_percent: 100 },
        });
    }

    return { state: next, events };
}
