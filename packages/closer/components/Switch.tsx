import type { Dispatch, SetStateAction } from 'react';

type StateSetter = Dispatch<SetStateAction<boolean>>;

interface Props {
  checked?: boolean;
  disabled?: boolean;
  name: string;
  label?: string;
  labelledBy?: string;
  // Accepted from FormField but never applied.
  className?: string;
  onChange: (checked: boolean) => void;
}

const isStateSetter = (onChange: Props['onChange']): onChange is StateSetter =>
  onChange.name.includes('dispatchSetState');

const Switch = ({
  checked,
  disabled,
  name,
  label,
  labelledBy = undefined,
  onChange,
}: Props) => {
  const handleChange = () => {
    if (isStateSetter(onChange)) {
      onChange((prevChecked) => !prevChecked);
    } else {
      onChange(!checked);
    }
  };
  return (
    <label
      htmlFor={name}
      className="switch flex relative justify-start items-center mb-4 cursor-pointer"
    >
      <input
        type="checkbox"
        id={name}
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={handleChange}
        {...(labelledBy && { 'aria-labelledby': labelledBy })}
      />
      <div className="w-11 h-6 shrink-0 bg-gray-200 rounded-full border border-gray-200 flex items-center toggle-bg dark:bg-gray-700 dark:border-gray-600"></div>
      {label && (
        <span className="label text-[15px] leading-snug text-gray-900">
          {label}
        </span>
      )}
    </label>
  );
};

export default Switch;
