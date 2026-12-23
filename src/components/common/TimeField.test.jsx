import { fireEvent, render, screen, within } from '@testing-library/react';
import TimeField from './TimeField';

test('selects hours and minutes in the custom time picker', () => {
  const onChange = jest.fn();
  render(<TimeField value="" onChange={onChange} ariaLabel="Start time" />);

  fireEvent.click(screen.getByRole('button', { name: 'Start time: choose time' }));
  fireEvent.click(within(screen.getByRole('listbox', { name: 'Hour' })).getByRole('option', { name: '21' }));
  expect(onChange).toHaveBeenLastCalledWith('21:00');

  const minuteOptions = within(screen.getByRole('listbox', { name: 'Minute' })).getAllByRole('option');
  expect(minuteOptions.map((option) => option.textContent)).toEqual([
    '00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55',
  ]);
  fireEvent.click(within(screen.getByRole('listbox', { name: 'Minute' })).getByRole('option', { name: '25' }));
  expect(onChange).toHaveBeenLastCalledWith('21:25');
});

test('clears an optional time', () => {
  const onChange = jest.fn();
  render(<TimeField value="21:25" onChange={onChange} ariaLabel="End time" clearable />);

  fireEvent.click(screen.getByRole('button', { name: 'End time: 21:25' }));
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

  expect(onChange).toHaveBeenCalledWith('');
  expect(screen.queryByRole('dialog', { name: 'Choose end time' })).not.toBeInTheDocument();
});
