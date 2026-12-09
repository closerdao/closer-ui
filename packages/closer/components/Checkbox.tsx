import type { ChangeEventHandler, ReactNode } from 'react';

import PropTypes from 'prop-types';

interface Props {
  className?: string;
  label?: string;
  children?: ReactNode;
  checked?: boolean;
  onChange?: ChangeEventHandler<HTMLInputElement>;
}

const Checkbox = ({ className, label, children, checked, onChange }: Props) => {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <input
        type="checkbox"
        className="w-4 h-4 bg-accent rounded-lg border-neutral-400 checked:text-slate-600 dark:bg-gray-700 dark:border-gray-600"
        checked={checked}
        onChange={onChange}
      />
      {children ? (
        children
      ) : (
        <label className="text-base font-normal text-gray-900 dark:text-gray-300 normal-case">
          {label}
        </label>
      )}
    </div>
  );
};

Checkbox.propTypes = {
  className: PropTypes.string,
  label: PropTypes.string,
  children: PropTypes.node,
  checked: PropTypes.bool,
  onChange: PropTypes.func,
};

export default Checkbox;
