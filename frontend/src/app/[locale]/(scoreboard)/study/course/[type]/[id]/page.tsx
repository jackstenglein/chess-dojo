import { Suspense } from 'react';
import { StudyPage } from '../../../[taskId]/StudyPage';

export function generateStaticParams() {
    return [];
}

/** Members can browse and annotate a course without recording time or task progress. */
export default async function Page(props: { params: Promise<{ type: string; id: string }> }) {
    const { type, id } = await props.params;
    return (
        <Suspense>
            <StudyPage source={{ kind: 'course', courseType: type, courseId: id }} />
        </Suspense>
    );
}
