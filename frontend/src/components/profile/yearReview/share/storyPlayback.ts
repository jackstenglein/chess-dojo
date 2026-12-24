/** When the story should move to the next slide on its own. The summary never does. */
export function shouldAutoAdvance(
    index: number,
    count: number,
    paused: boolean,
    holding: boolean,
    reducedMotion: boolean,
): boolean {
    if (reducedMotion || paused || holding || count < 2) {
        return false;
    }
    return index < count - 1;
}

export function stepStory(
    index: number,
    count: number,
    direction: 'next' | 'back' | 'replay',
): number {
    if (count < 1) {
        return 0;
    }
    if (direction === 'replay') {
        return 0;
    }
    if (direction === 'back') {
        return Math.max(0, index - 1);
    }
    return Math.min(count - 1, index + 1);
}
