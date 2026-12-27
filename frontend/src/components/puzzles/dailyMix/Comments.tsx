import {
    createDailyMixComment,
    deleteDailyMixComment,
    listDailyMixComments,
    reactToDailyMixComment,
} from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { ReactionButtons } from '@/components/newsfeed/ReactionList';
import { GetDailyMixSetRequest } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    countUpvotes,
    DAILY_MIX_COMMENT_LENGTH,
    DailyMixComment,
    DailyMixReaction,
    ReactToDailyMixCommentRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixComments';
import { DeleteOutlined, ThumbUp, ThumbUpOffAlt } from '@mui/icons-material';
import {
    Box,
    Button,
    CircularProgress,
    IconButton,
    Paper,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Member } from './Member';

type Reactions = ReactToDailyMixCommentRequest['types'];

/** The comments on a finished set. Visitors can read them, and members can write and react. */
export function Comments({ set: { date, level } }: { set: GetDailyMixSetRequest }) {
    const { user } = useAuth();
    const request = useRequest();
    const { onStart, onSuccess, onFailure } = request;
    /** In the order they came. An upvote only moves a comment the next time, not under the mouse. */
    const [comments, setComments] = useState<DailyMixComment[]>();

    useEffect(() => {
        onStart();
        listDailyMixComments({ date, level })
            .then(({ data }) => {
                setComments(data.comments);
                onSuccess();
            })
            .catch(onFailure);
    }, [date, level, onStart, onSuccess, onFailure]);

    const replace = (comment: DailyMixComment) =>
        setComments((list) => list?.map((c) => (c.id === comment.id ? comment : c)));

    const remove = (id: string) => {
        onStart();
        deleteDailyMixComment({ date, level, id })
            .then(() => {
                setComments((list) => list?.filter((c) => c.id !== id));
                onSuccess();
            })
            .catch(onFailure);
    };

    return (
        <Stack sx={{ gap: 1.5 }}>
            <Typography variant='h5'>Comments</Typography>
            {user && (
                <Editor
                    date={date}
                    level={level}
                    onCreate={(comment) => setComments((list) => [comment, ...(list ?? [])])}
                />
            )}
            {!comments && request.isLoading() && <CircularProgress size={24} />}
            {comments?.length === 0 && (
                <Typography color='text.secondary'>No comments yet</Typography>
            )}
            {comments?.map((comment) => (
                <Comment
                    key={comment.id}
                    set={{ date, level }}
                    comment={comment}
                    onChange={replace}
                    onDelete={
                        user && (user.isAdmin || user.username === comment.username)
                            ? () => remove(comment.id)
                            : undefined
                    }
                />
            ))}
            <RequestSnackbar request={request} />
        </Stack>
    );
}

function Editor({
    date,
    level,
    onCreate,
}: GetDailyMixSetRequest & { onCreate: (comment: DailyMixComment) => void }) {
    const request = useRequest();
    const [text, setText] = useState('');

    const submit = () => {
        request.onStart();
        createDailyMixComment({ date, level, text: text.trim() })
            .then(({ data }) => {
                onCreate(data);
                setText('');
                request.onSuccess();
            })
            .catch(request.onFailure);
    };

    return (
        <Stack sx={{ gap: 1, alignItems: 'flex-end' }}>
            <TextField
                fullWidth
                multiline
                minRows={2}
                maxRows={10}
                placeholder='Add a comment'
                value={text}
                onChange={(e) => setText(e.target.value)}
                slotProps={{
                    htmlInput: {
                        maxLength: DAILY_MIX_COMMENT_LENGTH,
                        'aria-label': 'Add a comment',
                    },
                }}
            />
            <Button
                variant='contained'
                disabled={!text.trim()}
                loading={request.isLoading()}
                onClick={submit}
            >
                Comment
            </Button>
            <RequestSnackbar request={request} />
        </Stack>
    );
}

function Comment({
    set,
    comment,
    onChange,
    onDelete,
}: {
    set: GetDailyMixSetRequest;
    comment: DailyMixComment;
    onChange: (comment: DailyMixComment) => void;
    onDelete?: () => void;
}) {
    const { user } = useAuth();
    const request = useRequest();
    const [deleting, setDeleting] = useState(false);
    const mine = user && comment.reactions[user.username];
    const upvotes = countUpvotes(comment);

    const save = (change: Partial<Pick<DailyMixReaction, 'upvoted' | 'types'>>) => {
        if (!user || request.isLoading()) return;
        const upvoted = change.upvoted ?? mine?.upvoted ?? false;
        const types = (change.types ?? mine?.types ?? []) as Reactions;
        request.onStart();
        reactToDailyMixComment({ ...set, id: comment.id, upvoted, types })
            .then(({ data }) => {
                onChange(data);
                request.onSuccess();
            })
            .catch(request.onFailure);
    };

    const reactionMap: Record<string, string[]> = {};
    for (const { displayName, types } of Object.values(comment.reactions)) {
        for (const type of types) (reactionMap[type] ??= []).push(displayName);
    }
    const toggle = (type: string) => {
        const types = mine?.types ?? [];
        save({
            types: types.includes(type) ? types.filter((t) => t !== type) : [...types, type],
        });
    };

    return (
        <Paper variant='outlined' sx={{ p: 2 }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Member member={comment} />
                </Box>
                <Typography
                    variant='body2'
                    sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}
                    title={new Date(comment.createdAt).toLocaleString()}
                >
                    {new Date(comment.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                    })}
                </Typography>
                {onDelete &&
                    (deleting ? (
                        <>
                            <Button size='small' color='error' onClick={onDelete}>
                                Delete
                            </Button>
                            <Button size='small' onClick={() => setDeleting(false)}>
                                Cancel
                            </Button>
                        </>
                    ) : (
                        <IconButton
                            size='small'
                            aria-label='Delete comment'
                            onClick={() => setDeleting(true)}
                        >
                            <DeleteOutlined fontSize='small' />
                        </IconButton>
                    ))}
            </Stack>
            <Typography sx={{ my: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {comment.text}
            </Typography>
            <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
                <Tooltip title={user ? '' : 'Sign in to upvote'}>
                    <span>
                        <Button
                            size='small'
                            variant={mine?.upvoted ? 'contained' : 'outlined'}
                            startIcon={mine?.upvoted ? <ThumbUp /> : <ThumbUpOffAlt />}
                            aria-label={`Upvote, ${upvotes} so far`}
                            aria-pressed={mine?.upvoted ?? false}
                            disabled={!user || user.username === comment.username}
                            onClick={() => save({ upvoted: !mine?.upvoted })}
                            sx={{ height: 28, minWidth: 0, borderRadius: 14 }}
                        >
                            {upvotes}
                        </Button>
                    </span>
                </Tooltip>
                <ReactionButtons
                    reactionMap={reactionMap}
                    isMine={(type) => mine?.types.includes(type) ?? false}
                    onReact={user && toggle}
                />
            </Stack>
            <RequestSnackbar request={request} />
        </Paper>
    );
}
