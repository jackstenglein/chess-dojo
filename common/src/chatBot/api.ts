import { z } from 'zod';

/** Verifies a request to send a chat message to DojoAI. */
export const ChatRequestSchema = z.object({
    /** The message to send to DojoAI. */
    message: z.string().trim().min(1).max(2000),
    /** The ID of the thread to send the message in. */
    threadId: z.string().min(1).optional(),
    /** Optional legacy/anonymous caller identifier. Ignored for authenticated requests. */
    resourceId: z.string().min(1).optional(),
});

/** A request to send a chat message to DojoAI. */
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

/** The response from DojoAI to a chat request. */
export interface ChatResponse {
    /** The content of the response. */
    text: string;
    /** The ID of the generated assistant message. */
    messageId?: string;
    /** The ID of the thread the message was saved to. */
    threadId?: string;
}

/** Verifies a request to get the bot message history. */
export const GetChatHistoryRequestSchema = z.object({
    /** The ID of the thread to get the messages from. */
    threadId: z.string().min(1).optional(),
});

/** A request to get the bot message history. */
export type GetChatHistoryRequest = z.infer<typeof GetChatHistoryRequestSchema>;

/** The response from a GetChatHistory request. */
export interface GetChatHistoryResponse {
    /** The messages in the history. */
    messages: Message[];
}

/** Verifies a request to submit feedback on a DojoAI message. */
export const ChatFeedbackRequestSchema = z.object({
    /** The ID of the assistant message being rated. */
    messageId: z.string().min(1),
    /** The ID of the thread containing the message. */
    threadId: z.string().min(1),
    /** Whether the reply was helpful. */
    rating: z.enum(['up', 'down']),
    /** Optional free-text feedback note. */
    comment: z.string().max(500).optional(),
});

/** A request to submit feedback on a DojoAI message. */
export type ChatFeedbackRequest = z.infer<typeof ChatFeedbackRequestSchema>;

/** A single message sent to/from DojoAI. */
export interface Message {
    /** The id of the message. */
    id: string;
    /** The role of the sender. */
    role: 'user' | 'assistant';
    /** The content of the message. */
    content: string;
    /** The date the message was created. */
    createdAt: string;
    /** Optional user feedback on an assistant message. */
    feedback?: 'up' | 'down';
    /** Legacy optional field retained for backward compatibility. */
    toolInvocations?: never[];
}
