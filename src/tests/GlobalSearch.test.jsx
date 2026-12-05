import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GlobalSearch from '../components/layout/GlobalSearch';
import { globalSearch } from '../api/searchApi';

jest.mock('../api/searchApi', () => ({ globalSearch: jest.fn() }));
jest.mock('../context/TaskContext', () => ({ useTaskContext: () => ({ boards: [], setActiveBoard: jest.fn() }) }));

function setup() {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><GlobalSearch /></MemoryRouter>);
  return screen.getByLabelText('Search anything');
}
const type = (input, value) => fireEvent.change(input, { target: { value } });
const debounce = async () => { await act(async () => { jest.advanceTimersByTime(300); }); };
beforeEach(() => { jest.useFakeTimers(); jest.resetAllMocks(); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

test('one-character input makes no request and rapid typing makes one', async () => {
  globalSearch.mockResolvedValue({ tasks: [] });
  const input = setup();
  type(input, 'a');
  await debounce();
  expect(globalSearch).not.toHaveBeenCalled();
  type(input, 'ab');
  type(input, 'abc');
  await debounce();
  expect(globalSearch).toHaveBeenCalledTimes(1);
  expect(globalSearch).toHaveBeenCalledWith('abc');
});

test('clearing invalidates a pending response even when the field is focused again', async () => {
  let finish;
  globalSearch.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const input = setup();
  type(input, 'old');
  await debounce();
  fireEvent.click(screen.getByLabelText('Clear search'));
  await act(async () => { finish({ tasks: [{ id: 1, title: 'Old task' }] }); });
  type(input, 'new');
  fireEvent.focus(input);
  expect(screen.queryByText('Old task')).not.toBeInTheDocument();
});

test('results from a previous query disappear during the next debounce', async () => {
  globalSearch.mockResolvedValue({ tasks: [{ id: 1, title: 'Old task' }] });
  const input = setup();
  type(input, 'old');
  await debounce();
  expect(screen.getByText('Old task')).toBeInTheDocument();
  type(input, 'new');
  expect(screen.queryByText('Old task')).not.toBeInTheDocument();
  expect(screen.getByText('Searching…')).toBeInTheDocument();
});

test('a slower query cannot overwrite more recent search results', async () => {
  let finish;
  globalSearch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ tasks: [{ id: 2, title: 'New task' }] });
  const input = setup();
  type(input, 'old');
  await debounce();
  type(input, 'new');
  await debounce();
  await act(async () => { finish({ tasks: [{ id: 1, title: 'Old task' }] }); });
  expect(screen.getByText('New task')).toBeInTheDocument();
  expect(screen.queryByText('Old task')).not.toBeInTheDocument();
});
