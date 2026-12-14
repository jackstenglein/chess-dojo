import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, vi } from 'vitest';

const htmlGetBoundingClientRect = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'getBoundingClientRect',
);
const elementScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
const windowInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
const windowLocation = Object.getOwnPropertyDescriptor(window, 'location');
const windowCrossOriginIsolated = Object.getOwnPropertyDescriptor(window, 'crossOriginIsolated');
const navigatorClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const globalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

function restoreDescriptor(
    target: object,
    property: string,
    descriptor: PropertyDescriptor | undefined,
) {
    if (descriptor) {
        Object.defineProperty(target, property, descriptor);
    } else {
        Reflect.deleteProperty(target, property);
    }
}

afterEach(() => {
    cleanup();
});

// isolate: false reuses the worker, module cache, and happy-dom window across
// files. Reset that shared state so one file cannot leak into the next.
afterAll(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
    restoreDescriptor(HTMLElement.prototype, 'getBoundingClientRect', htmlGetBoundingClientRect);
    restoreDescriptor(Element.prototype, 'scrollIntoView', elementScrollIntoView);
    restoreDescriptor(window, 'innerHeight', windowInnerHeight);
    restoreDescriptor(window, 'location', windowLocation);
    restoreDescriptor(window, 'crossOriginIsolated', windowCrossOriginIsolated);
    restoreDescriptor(navigator, 'clipboard', navigatorClipboard);
    restoreDescriptor(globalThis, 'window', globalWindow);
    localStorage.clear();
    sessionStorage.clear();
    document.body.replaceChildren();
    vi.resetModules();
});
