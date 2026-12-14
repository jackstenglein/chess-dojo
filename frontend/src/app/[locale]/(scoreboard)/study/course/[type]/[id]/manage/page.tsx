import { CourseManagePage } from '@/components/profile/trainingPlan/study/manage/CourseManagePage';
import { Suspense } from 'react';

export function generateStaticParams() {
    return [];
}

export default async function Page(props: { params: Promise<{ type: string; id: string }> }) {
    const { type, id } = await props.params;
    return (
        <Suspense>
            <CourseManagePage courseRef={{ type, id }} />
        </Suspense>
    );
}
