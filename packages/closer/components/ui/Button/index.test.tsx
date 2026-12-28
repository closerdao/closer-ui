import { render, screen } from '@testing-library/react';

import Button from '.';

describe('Button', () => {
  it('with href is one link styled like the button', () => {
    const { container } = render(
      <>
        <Button size="small" className="bg-accent-alt">
          Plain
        </Button>
        <Button size="small" className="bg-accent-alt" href="/stay">
          Linked
        </Button>
      </>,
    );

    const link = screen.getByRole('link', { name: 'Linked' });
    expect(link).toHaveAttribute('href', '/stay');
    expect(container.querySelectorAll('button')).toHaveLength(1);
    expect(link.className.trim()).toBe(
      screen.getByRole('button', { name: 'Plain' }).className.trim(),
    );
  });
});
