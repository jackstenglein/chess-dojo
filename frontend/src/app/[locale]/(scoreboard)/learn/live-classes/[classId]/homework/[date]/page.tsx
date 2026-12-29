'use client';

import { NextRequireAuth } from '@/components/auth/NextRequireAuth';
import { HomeworkPage } from './HomeworkPage';

export default function Page() {
    return <NextRequireAuth Component={HomeworkPage} />;
}
