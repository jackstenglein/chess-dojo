import {
    TEAM_TASKS_PATH,
    TeamCaller,
    TeamMember,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';

/** What the page shows: every task, or those of one person, project or tag. */
export type TaskView =
    | { kind: 'all' }
    | { kind: 'person'; id: string }
    | { kind: 'project'; id: string }
    | { kind: 'tag'; id: string };

/** Returns the search params of a view. */
export function viewParams(view: TaskView): Record<string, string> {
    return view.kind === 'all' ? { view: 'all' } : { [view.kind]: view.id };
}

/** Returns the link to a view. */
export function viewHref(view: TaskView): string {
    return `${TEAM_TASKS_PATH}?${new URLSearchParams(viewParams(view)).toString()}`;
}

/**
 * Returns the view that the search params ask for. Without one, or with one that no longer
 * exists, managers see every task and members their own.
 */
export function parseView(
    params: URLSearchParams,
    { me, members, projects }: { me: TeamCaller; members: TeamMember[]; projects: TeamProject[] },
): TaskView {
    const project = params.get('project');
    if (project && projects.some((p) => p.id === project)) {
        return { kind: 'project', id: project };
    }
    const person = params.get('person');
    if (person && (person === me.username || members.some((m) => m.id === person))) {
        return { kind: 'person', id: person };
    }
    const tag = params.get('tag');
    if (tag) {
        return { kind: 'tag', id: tag };
    }
    return me.role === 'manager' || params.get('view') === 'all'
        ? { kind: 'all' }
        : { kind: 'person', id: me.username };
}

/** Returns whether a task belongs in a view. */
export function isInView(task: TeamTask, view: TaskView): boolean {
    switch (view.kind) {
        case 'all':
            return true;
        case 'person':
            return task.assignee === view.id;
        case 'project':
            return task.projectId === view.id;
        case 'tag':
            return task.tags.includes(view.id);
    }
}
