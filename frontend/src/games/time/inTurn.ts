/**
 * Runs the function while nothing else run by this function is running, in this tab or another.
 * Saving to the timeline replaces all of a task's progress, so two at once could lose one.
 */
export function inTurn(fn: () => Promise<void>): Promise<void> {
    return navigator.locks ? navigator.locks.request('annotationTime', fn) : fn();
}
