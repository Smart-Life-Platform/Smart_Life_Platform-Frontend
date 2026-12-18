import { apiClient } from './apiClient';

const BASE = '/assistant';

// Gemini needs more time than the 15s default of the shared client.
const CHAT_TIMEOUT_MS = 90000;

const listOf = (data) => (Array.isArray(data) ? data : data?.results || []);

export const getConversations = async () => listOf((await apiClient.get(`${BASE}/conversations/`)).data);

export const getConversation = async (id) => (await apiClient.get(`${BASE}/conversations/${id}/`)).data;

export const createConversation = async (title) =>
  (await apiClient.post(`${BASE}/conversations/`, title ? { title } : {})).data;

export const deleteConversation = (id) => apiClient.delete(`${BASE}/conversations/${id}/`);

export const sendMessage = async ({ message, conversationId }) => {
  const payload = {
    message,
    ...(conversationId ? { conversation_id: conversationId } : {}),
  };
  try {
    const response = await apiClient.post(`${BASE}/chat/`, payload, { timeout: CHAT_TIMEOUT_MS });
    const body = response.data;
    if (body && body.success === false) {
      const err = new Error(body.error?.message || 'The assistant could not respond.');
      err.code = body.error?.code;
      err.retryable = Boolean(body.error?.retryable);
      throw err;
    }
    const data = body?.data ?? body ?? {};
    return {
      ...data,
      content: data.content ?? data.response ?? '',
      model: data.model ?? null,
      fallback_used: Boolean(data.fallback_used),
      retry_count: data.retry_count ?? 0,
    };
  } catch (error) {
    const errBody = error?.response?.data;
    if (errBody?.error) {
      const err = new Error(errBody.error.message || error.message || 'The assistant could not respond.');
      err.code = errBody.error.code;
      err.retryable = Boolean(errBody.error.retryable);
      throw err;
    }
    throw error;
  }
};
