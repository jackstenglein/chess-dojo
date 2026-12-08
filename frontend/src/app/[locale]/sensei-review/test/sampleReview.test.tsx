import { member, mocks, renderPage } from './harness';

import { EventType } from '@/analytics/events';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { grantClassAccess, hasClassAccess } from '../../class/classLead';
import { SAMPLE_REVIEW } from '../content/sampleReview';

const LEAD = {
    email: 'player@example.com',
    type: 'LIVE_CLASS',
    classId: 'GAME_REVIEW',
    attribution: {},
};

function sample() {
    return within(screen.getByRole('region', { name: SAMPLE_REVIEW.headline }));
}

/** The video itself: only on the page once the visitor may watch. */
function video() {
    return screen.queryByTitle(SAMPLE_REVIEW.videoTitle);
}

function emailField() {
    return sample().queryByLabelText(SAMPLE_REVIEW.gate.label);
}

function pressPlay() {
    fireEvent.click(sample().getByRole('button', { name: /Watch a full review/ }));
}

function pressHeroWatch() {
    const hero = within(screen.getByRole('region', { name: /A GM or IM reviews your games/ }));
    fireEvent.click(hero.getByRole('button', { name: 'Watch a full review' }));
}

function submitEmail(email: string) {
    fireEvent.change(sample().getByLabelText(SAMPLE_REVIEW.gate.label), {
        target: { value: email },
    });
    fireEvent.click(sample().getByRole('button', { name: SAMPLE_REVIEW.gate.button }));
}

function chapter(label: string) {
    return sample().getByRole('button', { name: new RegExp(label) });
}

beforeEach(() => {
    // Keeps the YouTube iframe from loading over the network in happy-dom.
    const { happyDOM } = window as unknown as {
        happyDOM?: { settings: { disableIframePageLoading: boolean } };
    };
    if (happyDOM) {
        happyDOM.settings.disableIframePageLoading = true;
    }
});

describe('"Watch a full review" in the hero', () => {
    it('opens the email gate for a logged-out visitor', () => {
        renderPage();

        pressHeroWatch();

        expect(emailField()).toHaveFocus();
        expect(video()).toBeNull();
    });

    it('plays the video for a member', () => {
        mocks.auth = { status: 'Authenticated', user: member(SubscriptionTier.Free) };
        renderPage();

        pressHeroWatch();

        expect(video()).toBeInTheDocument();
        expect(emailField()).toBeNull();
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.trackEvent).toHaveBeenCalledWith(EventType.SenseiReviewSamplePlay, {
            gated: false,
            from_chapter: false,
        });
    });
});

describe('the email gate', () => {
    it('takes an email with no consent box, posts a GAME_REVIEW lead and plays the video', async () => {
        renderPage();

        pressPlay();
        expect(sample().queryByRole('checkbox')).toBeNull();
        submitEmail('player@example.com');

        await waitFor(() => expect(video()).toBeInTheDocument());
        expect(mocks.post).toHaveBeenCalledWith('/public/lead', LEAD, {
            functionName: 'registerLead',
        });
        expect(video()?.getAttribute('src')).toMatch(
            /^https:\/\/www\.youtube-nocookie\.com\/embed\/p98XXb2d8i4\?/,
        );
        expect(hasClassAccess()).toBe(true);
        expect(mocks.trackEvent).toHaveBeenCalledWith(
            EventType.SenseiReviewGateSubmit,
            expect.objectContaining({ location: 'sample-review' }),
        );
        expect(mocks.trackEvent).toHaveBeenCalledWith(EventType.SenseiReviewSamplePlay, {
            gated: true,
            from_chapter: false,
        });
    });

    it('asks again for an email that is not valid and posts nothing', () => {
        renderPage();

        pressPlay();
        submitEmail('not-an-email');

        expect(sample().getByRole('alert')).toHaveTextContent(SAMPLE_REVIEW.gate.error);
        expect(mocks.post).not.toHaveBeenCalled();
        expect(video()).toBeNull();
    });

    it('plays the video even when the request fails', async () => {
        mocks.post.mockRejectedValueOnce(new Error('offline'));
        renderPage();

        pressPlay();
        submitEmail('player@example.com');

        await waitFor(() => expect(video()).toBeInTheDocument());
        expect(mocks.post).toHaveBeenCalledTimes(1);
    });

    it('is skipped for a returning visitor who already unlocked the video', () => {
        grantClassAccess();
        renderPage();

        pressPlay();

        expect(video()).toBeInTheDocument();
        expect(emailField()).toBeNull();
        expect(mocks.post).not.toHaveBeenCalled();
    });
});

describe('chapters', () => {
    it('lists every chapter and keeps the one picked through the gate', async () => {
        renderPage();

        for (const { at, label } of SAMPLE_REVIEW.chapters) {
            expect(chapter(label)).toHaveTextContent(at);
        }
        fireEvent.click(chapter('Where it went wrong'));
        expect(video()).toBeNull();
        submitEmail('player@example.com');

        await waitFor(() => expect(video()).toBeInTheDocument());
        expect(video()?.getAttribute('src')).toContain('start=3059');
    });

    it('seeks the unlocked video and marks the chapter that is playing', () => {
        grantClassAccess();
        renderPage();

        pressPlay();
        fireEvent.click(chapter('The trades on e3'));

        expect(video()?.getAttribute('src')).toContain('start=1944');
        expect(chapter('The trades on e3')).toHaveAttribute('aria-current', 'true');

        // The player reports its position; the list follows it.
        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    origin: 'https://www.youtube-nocookie.com',
                    data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 3100 } }),
                }),
            );
        });

        expect(chapter('The clock graph')).toHaveAttribute('aria-current', 'true');
        expect(chapter('The trades on e3')).not.toHaveAttribute('aria-current');
    });
});
