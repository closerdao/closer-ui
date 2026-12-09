import { fireEvent, screen } from '@testing-library/react';

import { renderWithNextIntl } from '../test/utils';
import FormField from './FormField';

const skillsField = {
  name: 'skills',
  type: 'multi-select',
  label: 'Skills',
  options: ['Carpentry', 'Plumbing'],
};

describe('FormField multi-select', () => {
  it('renders a record saved without the field at all', () => {
    // Edit mode feeds the API record straight in, so a project created before
    // `skills` existed has no array here.
    renderWithNextIntl(
      <FormField {...skillsField} data={{}} update={jest.fn()} />,
    );

    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    boxes.forEach((box) => expect(box).not.toBeChecked());
  });

  it('starts the selection from empty when the field is missing', () => {
    const update = jest.fn();
    renderWithNextIntl(
      <FormField {...skillsField} data={{}} update={update} />,
    );

    fireEvent.click(screen.getAllByRole('checkbox')[0]);

    expect(update).toHaveBeenCalledWith('skills', ['Carpentry']);
  });

  it('reflects and toggles an existing selection', () => {
    const update = jest.fn();
    renderWithNextIntl(
      <FormField
        {...skillsField}
        data={{ skills: ['Carpentry'] }}
        update={update}
      />,
    );

    const [carpentry, plumbing] = screen.getAllByRole('checkbox');
    expect(carpentry).toBeChecked();
    expect(plumbing).not.toBeChecked();

    fireEvent.click(carpentry);
    expect(update).toHaveBeenCalledWith('skills', []);
  });

  it('renders options supplied by a dynamic field', () => {
    renderWithNextIntl(
      <FormField
        {...skillsField}
        data={{}}
        update={jest.fn()}
        dynamicField={{ name: 'skills', options: ['Stoneworks'] }}
      />,
    );

    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByText('Stoneworks')).toBeInTheDocument();
  });

  it('renders nothing rather than throwing when a dynamic field has no options', () => {
    renderWithNextIntl(
      <FormField
        {...skillsField}
        data={{}}
        update={jest.fn()}
        dynamicField={{ name: 'skills' }}
      />,
    );

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });
});

describe('FormField select', () => {
  const categoryField = {
    name: 'category',
    type: 'select',
    label: 'Category',
    options: [
      { label: 'Connection', value: 'connection' },
      { label: 'Knowledge', value: 'knowledge' },
    ],
  };

  it('stays changeable unless isDisabled is set', () => {
    renderWithNextIntl(
      <FormField
        {...categoryField}
        data={{ category: 'connection' }}
        update={jest.fn()}
      />,
    );

    expect(screen.getByRole('combobox')).not.toBeDisabled();
  });

  it('honours isDisabled the same way text and switch fields do', () => {
    renderWithNextIntl(
      <FormField
        {...categoryField}
        data={{ category: 'connection' }}
        update={jest.fn()}
        isDisabled
      />,
    );

    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});

describe('FormField price', () => {
  const currencyConfig = { tokenCur: 'TDF', fiatCur: 'EUR' };

  it('keeps a stored token price in another currency and says what editing does', () => {
    const update = jest.fn();
    renderWithNextIntl(
      <FormField
        name="tokenPrice"
        type="currency"
        data={{ tokenPrice: { val: 3, cur: 'ETH' } }}
        update={update}
        currencyConfig={currencyConfig}
      />,
    );

    expect(update).not.toHaveBeenCalled();
    expect(screen.getByText('ETH')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Saved in ETH. Changing the amount moves it to TDF, the community token.',
      ),
    ).toBeInTheDocument();
  });

  it('shows no hint when the token price is already in the community token', () => {
    renderWithNextIntl(
      <FormField
        name="tokenPrice"
        type="currency"
        data={{ tokenPrice: { val: 3, cur: 'TDF' } }}
        update={jest.fn()}
        currencyConfig={currencyConfig}
      />,
    );

    expect(screen.getByText('TDF')).toBeInTheDocument();
    expect(screen.queryByText(/Saved in/)).not.toBeInTheDocument();
  });

  it('still moves a stored fiat price to the platform currency', () => {
    const update = jest.fn();
    renderWithNextIntl(
      <FormField
        name="fiatPrice"
        type="currency"
        data={{ fiatPrice: { val: 3, cur: 'USD' } }}
        update={update}
        currencyConfig={currencyConfig}
      />,
    );

    expect(update).toHaveBeenCalledWith('fiatPrice', { val: 3, cur: 'EUR' });
  });
});
