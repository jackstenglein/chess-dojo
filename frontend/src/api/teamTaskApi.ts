import {
    ListProjectUpdatesResponse,
    ListTeamTasksResponse,
    ProjectUpdate,
    SetTeamTaskDoneResponse,
    TeamMember,
    TeamProject,
    TeamProjectFields,
    TeamRole,
    TeamTask,
    TeamTaskFields,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

const taskPath = (id: string) => `/team-tasks/${encodeURIComponent(id)}`;
const projectPath = (id: string) => `/team-projects/${encodeURIComponent(id)}`;
const memberPath = (username: string) => `/team-members/${encodeURIComponent(username)}`;

/** Lists the team, its projects and its tasks. Only for people on the team and admins. */
export function listTeamTasks(): Promise<AxiosResponse<ListTeamTasksResponse>> {
    return axiosService.get<ListTeamTasksResponse>('/team-tasks', {
        functionName: 'listTeamTasks',
    });
}

/** Adds a task. */
export function createTeamTask(fields: TeamTaskFields): Promise<AxiosResponse<TeamTask>> {
    return axiosService.post<TeamTask>('/team-tasks', fields, { functionName: 'createTeamTask' });
}

/** Changes an open task. */
export function updateTeamTask(
    id: string,
    fields: TeamTaskFields,
): Promise<AxiosResponse<TeamTask>> {
    return axiosService.put<TeamTask>(taskPath(id), fields, { functionName: 'updateTeamTask' });
}

/** Finishes or reopens a task. */
export function setTeamTaskDone(
    id: string,
    done: boolean,
): Promise<AxiosResponse<SetTeamTaskDoneResponse>> {
    return axiosService.put<SetTeamTaskDoneResponse>(
        `${taskPath(id)}/done`,
        { done },
        { functionName: 'setTeamTaskDone' },
    );
}

/** Ticks or unticks a subtask. */
export function setSubtaskDone(
    id: string,
    subtaskId: string,
    done: boolean,
): Promise<AxiosResponse<TeamTask>> {
    return axiosService.put<TeamTask>(
        `${taskPath(id)}/subtasks/${encodeURIComponent(subtaskId)}`,
        { done },
        { functionName: 'setSubtaskDone' },
    );
}

/** Deletes a task. */
export function deleteTeamTask(id: string): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(taskPath(id), { functionName: 'deleteTeamTask' });
}

/** Adds a project. Managers only. */
export function createTeamProject(fields: TeamProjectFields): Promise<AxiosResponse<TeamProject>> {
    return axiosService.post<TeamProject>('/team-projects', fields, {
        functionName: 'createTeamProject',
    });
}

/** Changes a project. Only for managers and the person in charge of it. */
export function updateTeamProject(
    id: string,
    fields: TeamProjectFields,
): Promise<AxiosResponse<TeamProject>> {
    return axiosService.put<TeamProject>(projectPath(id), fields, {
        functionName: 'updateTeamProject',
    });
}

/** Deletes a project that has no open tasks. Managers only. */
export function deleteTeamProject(id: string): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(projectPath(id), {
        functionName: 'deleteTeamProject',
    });
}

/** Lists the updates of a project, latest first. */
export function listProjectUpdates(
    projectId: string,
): Promise<AxiosResponse<ListProjectUpdatesResponse>> {
    return axiosService.get<ListProjectUpdatesResponse>(`${projectPath(projectId)}/updates`, {
        functionName: 'listProjectUpdates',
    });
}

/** Lists the latest updates of every project, latest first. */
export function listTeamUpdates(): Promise<AxiosResponse<ListProjectUpdatesResponse>> {
    return axiosService.get<ListProjectUpdatesResponse>('/team-updates', {
        functionName: 'listTeamUpdates',
    });
}

/** Posts an update on a project. */
export function createProjectUpdate(
    projectId: string,
    text: string,
    important: boolean,
): Promise<AxiosResponse<ProjectUpdate>> {
    return axiosService.post<ProjectUpdate>(
        `${projectPath(projectId)}/updates`,
        { text, important },
        { functionName: 'createProjectUpdate' },
    );
}

/** Deletes an update. Only for who posted it and those who run the project. */
export function deleteProjectUpdate(
    projectId: string,
    updateId: string,
): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(
        `${projectPath(projectId)}/updates/${encodeURIComponent(updateId)}`,
        { functionName: 'deleteProjectUpdate' },
    );
}

/** Adds someone to the team or changes their role. Managers only. */
export function setTeamMember(
    username: string,
    role: TeamRole,
): Promise<AxiosResponse<TeamMember>> {
    return axiosService.put<TeamMember>(
        memberPath(username),
        { role },
        { functionName: 'setTeamMember' },
    );
}

/** Takes someone off the team. Managers only. */
export function removeTeamMember(username: string): Promise<AxiosResponse<{ username: string }>> {
    return axiosService.delete<{ username: string }>(memberPath(username), {
        functionName: 'removeTeamMember',
    });
}
