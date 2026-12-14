import { dojoCohorts } from '@/database/user';
import { TimeManagementLeaderboardPage } from '@/scoreboard/timeManagement/TimeManagementLeaderboard';

export function generateStaticParams() {
    return dojoCohorts.map((cohort) => ({ type: cohort }));
}

export default async function Page(props: { params: Promise<{ type: string }> }) {
    const params = await props.params;
    const { type } = params;

    return <TimeManagementLeaderboardPage type={type} />;
}
