import { marshall } from '@aws-sdk/util-dynamodb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/client-dynamodb', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    DynamoDBClient: class {
        send = mocks.send;
    },
}));

import { syncRecordingToCourse } from './syncCourseRecording';

const recording = {
    liveClassId: 'class-1',
    date: '2026-03-15',
    url: 'https://www.youtube.com/embed/abc123',
    title: 'Class 1',
};

function courseItem(revision: string) {
    return marshall({
        type: 'WORKSHOP',
        id: 'course-1',
        liveClassId: 'class-1',
        revision,
        chapters: [],
    });
}

describe('syncRecordingToCourse', () => {
    beforeEach(() => {
        mocks.send.mockReset();
    });

    it('reloads and retries after a revision conflict', async () => {
        mocks.send
            .mockResolvedValueOnce({ Items: [courseItem('rev-1')] })
            .mockResolvedValueOnce({ Item: courseItem('rev-1') })
            .mockRejectedValueOnce({ name: 'ConditionalCheckFailedException' })
            .mockResolvedValueOnce({ Items: [courseItem('rev-2')] })
            .mockResolvedValueOnce({ Item: courseItem('rev-2') })
            .mockResolvedValueOnce({});

        await syncRecordingToCourse(recording);

        expect(mocks.send).toHaveBeenCalledTimes(6);
        const firstPut = mocks.send.mock.calls[2][0].input;
        const retryPut = mocks.send.mock.calls[5][0].input;
        expect(firstPut.ConditionExpression).toContain('#revision');
        expect(retryPut.Item.revision.S).not.toBe('rev-2');
    });
});
