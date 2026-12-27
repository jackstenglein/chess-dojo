import { describe, expect, it } from 'vitest';
import {
    applyYoutubeUpdate,
    initialVideoTrackingState,
    parseYoutubeMessage,
} from './youtubeProgress';

const title = 'Logical Chess Move by Move with GM Jesse Kraai';

describe('parseYoutubeMessage', () => {
    it('reads playback state and progress for this player', () => {
        expect(
            parseYoutubeMessage(
                JSON.stringify({
                    event: 'onStateChange',
                    info: 1,
                    id: 'player',
                    channel: 'widget',
                }),
                'player',
            ),
        ).toEqual({ playerState: 1 });

        expect(
            parseYoutubeMessage(
                {
                    event: 'infoDelivery',
                    id: 'player',
                    channel: 'widget',
                    info: { currentTime: 30, duration: 100, playerState: 1 },
                },
                'player',
            ),
        ).toEqual({ currentTime: 30, duration: 100, playerState: 1 });
    });

    it('ignores another player and junk payloads', () => {
        expect(
            parseYoutubeMessage(
                { event: 'onStateChange', info: 1, id: 'other', channel: 'widget' },
                'player',
            ),
        ).toBeUndefined();
        expect(parseYoutubeMessage('not-json', 'player')).toBeUndefined();
    });
});

describe('applyYoutubeUpdate', () => {
    it('fires start once, then each milestone that playback has reached', () => {
        const started = applyYoutubeUpdate(initialVideoTrackingState(), { playerState: 1 }, title);
        expect(started.events.map((event) => event.name)).toEqual(['video_start']);

        const again = applyYoutubeUpdate(started.state, { playerState: 1 }, title);
        expect(again.events).toEqual([]);

        const jumped = applyYoutubeUpdate(again.state, { currentTime: 80, duration: 100 }, title);
        expect(jumped.events.map((event) => event.params.video_percent)).toEqual([25, 50, 75]);

        const done = applyYoutubeUpdate(jumped.state, { playerState: 0 }, title);
        expect(done.events).toEqual([
            { name: 'video_complete', params: { video_title: title, video_percent: 100 } },
        ]);
        expect(applyYoutubeUpdate(done.state, { playerState: 0 }, title).events).toEqual([]);
    });
});
