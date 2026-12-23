import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AssistantPage from '../pages/AssistantPage';
import { deleteConversation, getAssistantContext, getConversation, getConversations, sendMessage } from '../api/assistantApi';

jest.mock('../context/TaskContext', () => ({
  useTaskContext: () => ({ loadTasks: jest.fn(), loadMetadata: jest.fn() }),
}));
jest.mock('../api/tasksApi', () => ({
  TASK_FIELDS: { card: 'card', calendar: 'calendar', overview: 'overview' },
}));
jest.mock('../api/assistantApi', () => ({
  getConversations: jest.fn(), getConversation: jest.fn(),
  sendMessage: jest.fn(), deleteConversation: jest.fn(),
  renameConversation: jest.fn(), clearConversation: jest.fn(),
  getAssistantContext: jest.fn().mockRejectedValue(new Error('context unavailable')),
}));

function renderPage() {
  return render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <AssistantPage />
  </MemoryRouter>);
}

const openTab = (name) => fireEvent.click(screen.getByRole('tab', { name }));
const openHistory = () => openTab(/Conversation history/);
const openChat = () => openTab(/^Assistant/);

beforeEach(() => {
  jest.resetAllMocks();
  getConversations.mockResolvedValue([{ id: 'a', title: 'Chat A' }, { id: 'b', title: 'Chat B' }]);
  getConversation.mockResolvedValue({ messages: [] });
  getAssistantContext.mockRejectedValue(new Error('context unavailable'));
});

test('late initial conversation cannot overwrite the chat selected afterwards', async () => {
  let finishOld;
  getConversation.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
    .mockResolvedValueOnce({ messages: [{ id: 2, content: 'Current reply' }] });
  renderPage();
  openHistory();
  fireEvent.click(await screen.findByTitle('Chat B'));
  await screen.findByText('Current reply');
  await act(async () => { finishOld({ messages: [{ id: 1, content: 'Stale reply' }] }); });
  expect(screen.queryByText('Stale reply')).not.toBeInTheDocument();
  expect(screen.getByText('Current reply')).toBeInTheDocument();
});

test('new chat stays empty when the previous conversation arrives late', async () => {
  let finishOld;
  getConversation.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
  renderPage();
  openHistory();
  await screen.findByTitle('Chat A');
  fireEvent.click(screen.getByRole('button', { name: /New chat/ }));
  await act(async () => { finishOld({ messages: [{ id: 1, content: 'Stale reply' }] }); });
  expect(screen.queryByText('Stale reply')).not.toBeInTheDocument();
  expect(screen.getByText('How can I make your day easier?')).toBeInTheDocument();
});

test('one in-flight message prevents duplicates and conversation switching', async () => {
  let finishSend;
  sendMessage.mockImplementation(() => new Promise(resolve => { finishSend = resolve; }));
  renderPage();
  const input = screen.getByLabelText('Message the assistant');
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { value: 'Hello' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.change(input, { target: { value: 'Another question' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: /New chat/ })).toBeDisabled();
  openHistory();
  expect(screen.getByTitle('Chat B')).toBeDisabled();
  openChat();
  await act(async () => { finishSend({ response: 'Done', conversation_id: 'a', action: 'chat' }); });
  expect(screen.getByText('Done')).toBeInTheDocument();
  openHistory();
  expect(screen.getByTitle('Chat B')).toBeEnabled();
});

test('a failed send restores the question and permits another attempt', async () => {
  sendMessage.mockRejectedValueOnce(new Error('Assistant unavailable'));
  renderPage();
  const input = screen.getByLabelText('Message the assistant');
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { value: 'Keep my question' } });
  fireEvent.click(screen.getByLabelText('Send message'));
  await screen.findByRole('alert');
  expect(input).toHaveValue('Keep my question');
  expect(screen.getByLabelText('Send message')).toBeEnabled();
});

test('deleting an old chat does not clear the chat selected while deletion was pending', async () => {
  let finishDelete;
  deleteConversation.mockImplementation(() => new Promise(resolve => { finishDelete = resolve; }));
  getConversation.mockResolvedValueOnce({ messages: [] })
    .mockResolvedValueOnce({ messages: [{ id: 2, content: 'Keep this reply' }] });
  renderPage();
  await waitFor(() => expect(screen.getByLabelText('Message the assistant')).toBeEnabled());
  openHistory();
  fireEvent.click(screen.getByLabelText('Delete Chat A'));
  fireEvent.click(screen.getByRole('button', { name: 'Delete' })); // підтвердження у модальному вікні
  fireEvent.click(screen.getByTitle('Chat B'));
  await screen.findByText('Keep this reply');
  await act(async () => { finishDelete(); });
  expect(screen.getByText('Keep this reply')).toBeInTheDocument();
  openHistory();
  expect(screen.queryByTitle('Chat A')).not.toBeInTheDocument();
});

test('the chat header uses the assistant mark from the sidebar, not a robot icon', () => {
  renderPage();
  expect(document.querySelector('.assistant-chat-header .assistant-glyph')).not.toBeNull();
  expect(document.querySelector('.assistant-chat-header .assistant-glyph').getAttribute('style')).toContain('width: 18px');
});
