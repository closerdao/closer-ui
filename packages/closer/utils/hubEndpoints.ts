import type { AgentChatResponse } from '../types/agentChat';
import { throwApiError, trpc } from './trpc';

export const postAgentChat = async (body: {
  content: string;
  room?: string;
}): Promise<AgentChatResponse> => {
  const result = await trpc.agent.chat.mutate(body).catch(throwApiError);
  return result as AgentChatResponse;
};

export const postReportIssue = async (body: {
  message: string;
  userEmail: string | null | undefined;
}): Promise<void> => {
  await trpc.support.reportIssue.mutate(body).catch(throwApiError);
};

export const triggerDeploy = async (): Promise<void> => {
  await trpc.deploy.trigger.mutate({}).catch(throwApiError);
};
