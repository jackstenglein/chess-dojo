import {
    ListTeamTasksResponse,
    SetTeamTaskDoneResponse,
    TeamMember,
    TeamRole,
    TeamTask,
    TeamTaskFields,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

const taskPath = (id: string) => `/team-tasks/${encodeURIComponent(id)}`;
const memberPath = (username: string) => `/team-members/${encodeURIComponent(username)}`;

/** Lists the team and its tasks. Only for people on the team and admins. */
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

/** Deletes a task. */
export function deleteTeamTask(id: string): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(taskPath(id), { functionName: 'deleteTeamTask' });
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
