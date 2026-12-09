import { WhatsNewIcon } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { SvgIconComponent } from '@mui/icons-material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import ExtensionIcon from '@mui/icons-material/Extension';
import FitnessCenterIcon from '@mui/icons-material/FitnessCenter';
import ForumIcon from '@mui/icons-material/Forum';
import InsightsIcon from '@mui/icons-material/Insights';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import OndemandVideoIcon from '@mui/icons-material/OndemandVideo';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import TimerIcon from '@mui/icons-material/Timer';

/** The icon component and admin-facing label for each What's New icon. */
export const WHATS_NEW_ICON_OPTIONS: Record<
    WhatsNewIcon,
    { Icon: SvgIconComponent; label: string }
> = {
    sparkle: { Icon: AutoAwesomeIcon, label: 'General' },
    puzzle: { Icon: ExtensionIcon, label: 'Puzzles / tactics' },
    timer: { Icon: TimerIcon, label: 'Speed / timed' },
    rocket: { Icon: RocketLaunchIcon, label: 'Getting started' },
    training: { Icon: FitnessCenterIcon, label: 'Training' },
    book: { Icon: MenuBookIcon, label: 'Courses / books' },
    video: { Icon: OndemandVideoIcon, label: 'Videos / classes' },
    trophy: { Icon: EmojiEventsIcon, label: 'Tournaments' },
    calendar: { Icon: CalendarMonthIcon, label: 'Events' },
    community: { Icon: ForumIcon, label: 'Community' },
    chart: { Icon: InsightsIcon, label: 'Stats / progress' },
};

/** Renders a card's icon, falling back to sparkle. */
export function WhatsNewIconView({ icon }: { icon?: WhatsNewIcon }) {
    const { Icon } = WHATS_NEW_ICON_OPTIONS[icon ?? 'sparkle'] ?? WHATS_NEW_ICON_OPTIONS.sparkle;
    return <Icon />;
}
