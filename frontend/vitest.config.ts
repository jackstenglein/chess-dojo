import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [react()],
    envPrefix: 'NEXT_PUBLIC_',
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src'),
            '~': path.resolve(__dirname),
            'node_modules/next-navigation-guard': path.resolve(
                __dirname,
                'node_modules/next-navigation-guard',
            ),
        },
    },
    test: {
        environment: 'happy-dom',
        isolate: false,
        unstubGlobals: true,
        unstubEnvs: true,
        include: ['./src/**/*.test.ts', './src/**/*.test.tsx'],
        setupFiles: ['./src/setupTests.ts'],
        server: {
            deps: {
                // https://github.com/vercel/next.js/issues/77200
                inline: ['next-intl'],
            },
        },
    },
});
