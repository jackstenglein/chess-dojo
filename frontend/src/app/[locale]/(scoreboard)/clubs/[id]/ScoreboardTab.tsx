import { useAuth } from '@/auth/Auth';
import { ScoreboardToolbar } from '@/components/scoreboard/ScoreboardToolbar';
import { ScoreboardSummary } from '@/database/scoreboard';
import Scoreboard from '@/scoreboard/Scoreboard';
import { Club, isSenseiReviewClub } from '@jackstenglein/chess-dojo-common/src/database/club';

interface ScoreboardTabProps {
    data?: ScoreboardSummary[];
    club?: Club;
}

export const ScoreboardTab: React.FC<ScoreboardTabProps> = ({ data, club }) => {
    const { user } = useAuth();
    return (
        <Scoreboard
            user={user}
            rows={data || []}
            loading={false}
            highlightLast7Days={isSenseiReviewClub(club)}
            slots={{ toolbar: ScoreboardToolbar }}
        />
    );
};
