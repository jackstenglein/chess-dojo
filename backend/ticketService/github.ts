import axios from 'axios';

export interface GithubIssueRequest {
    owner: string;
    repo: string;
    token: string;
    title: string;
    body: string;
    labels: string[];
}

/**
 * Creates a GitHub issue and returns the Discord message that should be posted afterward.
 * @param request Issue fields and credentials.
 * @returns A markdown link to the issue, or a failure message.
 */
export async function createGithubIssue(request: GithubIssueRequest): Promise<string> {
    const response = await axios.post(
        `https://api.github.com/repos/${request.owner}/${request.repo}/issues`,
        {
            title: request.title,
            body: request.body,
            labels: request.labels,
        },
        {
            headers: {
                Authorization: `Bearer ${request.token}`,
                Accept: 'application/vnd.github+json',
                'Content-Type': 'application/json',
                'User-Agent': 'chess-dojo-tickets',
            },
            validateStatus: () => true,
        },
    );
    if (response.status === 201 && typeof response.data?.html_url === 'string') {
        return `[View ticket on GitHub](${response.data.html_url})`;
    }
    console.error('Failed to create GitHub issue', response.status, response.data);
    return 'Failed to create the issue.';
}
