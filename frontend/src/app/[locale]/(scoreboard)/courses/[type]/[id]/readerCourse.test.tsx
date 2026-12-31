import { polgarPart1 } from '@/components/profile/trainingPlan/study/overviewFixtures';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ModulePage from './[chapter]/[module]/page';
import CourseLandingPage from './page';

const mocks = vi.hoisted(() => ({
    redirect: vi.fn((args: { href: string; locale: string }) => {
        throw new Error(`NEXT_REDIRECT ${args.locale} ${args.href}`);
    }),
    hasAuthSession: vi.fn(),
    getPublicCourse: vi.fn(),
}));

vi.mock('@/i18n/navigation', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    redirect: mocks.redirect,
}));
vi.mock('@/auth/hasAuthSession', () => ({ hasAuthSession: mocks.hasAuthSession }));
vi.mock('./courseLanding', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getPublicCourse: mocks.getPublicCourse,
}));
vi.mock('./[chapter]/[module]/CoursePage', () => ({ CoursePage: () => null }));

const params = (type: string, locale = 'en') =>
    Promise.resolve({ locale, type, id: 'c-123', chapter: '1', module: '2' });

describe('Legacy course links', () => {
    beforeEach(() => {
        mocks.redirect.mockClear();
        mocks.hasAuthSession.mockReset().mockResolvedValue(true);
        mocks.getPublicCourse.mockReset().mockResolvedValue(null);
    });

    it('redirects member courses to the Reader', async () => {
        await expect(CourseLandingPage({ params: params('MEMBER') })).rejects.toThrow(
            'NEXT_REDIRECT en /study/course/MEMBER/c-123',
        );
    });

    it('preserves the locale when redirecting a module to the Reader', async () => {
        await expect(ModulePage({ params: params('MEMBER', 'de') })).rejects.toThrow(
            'NEXT_REDIRECT de /study/course/MEMBER/c-123',
        );
    });

    it('redirects signed-out visitors to the Reader before sign-in', async () => {
        mocks.hasAuthSession.mockResolvedValue(false);
        await expect(CourseLandingPage({ params: params('MEMBER') })).rejects.toThrow(
            'NEXT_REDIRECT en /study/course/MEMBER/c-123',
        );
    });

    it('redirects public studies with Reader settings before rendering the landing page', async () => {
        mocks.hasAuthSession.mockResolvedValue(false);
        mocks.getPublicCourse.mockResolvedValue({
            course: { ...polgarPart1, offeredModes: ['solve'] },
        });
        await expect(CourseLandingPage({ params: params('STUDY', 'de') })).rejects.toThrow(
            'NEXT_REDIRECT de /study/course/STUDY/c-123',
        );
    });

    it('shows the public landing page for a study without Reader settings', async () => {
        mocks.hasAuthSession.mockResolvedValue(false);
        mocks.getPublicCourse.mockResolvedValue({ course: polgarPart1 });
        await expect(CourseLandingPage({ params: params('STUDY') })).resolves.toBeTruthy();
        expect(mocks.redirect).not.toHaveBeenCalled();
    });

    it('keeps catalog courses in the old viewer', async () => {
        await expect(CourseLandingPage({ params: params('OPENING') })).resolves.toBeTruthy();
        await expect(ModulePage({ params: params('ENDGAME') })).resolves.toBeTruthy();
        expect(mocks.redirect).not.toHaveBeenCalled();
    });
});
