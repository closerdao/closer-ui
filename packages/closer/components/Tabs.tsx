import Link from 'next/link';

import { type MouseEvent, type ReactNode, useState } from 'react';

interface Tab {
  title: string;
  value?: string;
  href?: string;
  disabled?: boolean;
  content?: ReactNode;
  datePicker?: ReactNode;
}

interface Props {
  tabs: Tab[];
  onChange?: (tab: Tab) => void;
  initialCurrentTab?: number;
}

const styleMap = {
  base: 'inline-block py-4 px-4 text-sm font-medium text-center rounded-t-lg',
  normal:
    'text-gray-500 border-b-2 border-transparent hover:text-gray-600 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300',
  active: 'text-accent border-b-2 border-accent active',
  disabled: 'text-gray-400 cursor-not-allowed dark:text-gray-500',
};

const Tabs = ({ tabs, onChange = undefined, initialCurrentTab = 0 }: Props) => {
  const [currentTab, setCurrentTab] = useState(initialCurrentTab);

  return (
    <>
      <div className="border-b border-gray-200 dark:border-gray-700">
        <ul className="flex flex-wrap -mb-px">
          {tabs &&
            tabs.map((tab, index) => (
              <li className="mr-2" key={`${tab.value || index}`}>
                <Link
                  href={tab.href || '#'}
                  onClick={(e: MouseEvent<HTMLAnchorElement>) => {
                    if (!tab.href) {
                      e.preventDefault();
                    }
                    setCurrentTab(index);
                    if (onChange) {
                      onChange(tab);
                    }
                  }}
                  className={`${styleMap.base} ${
                    tab.disabled
                      ? styleMap.disabled
                      : index === currentTab
                        ? styleMap.active
                        : styleMap.normal
                  }`}
                >
                  {tab.title}
                </Link>
              </li>
            ))}
        </ul>
      </div>
      <div className="tab-content mt-3 mb-3 py-3">
        {tabs && tabs[currentTab] && tabs[currentTab].content}
        {tabs[currentTab].datePicker &&
          tabs[currentTab].title === 'general' &&
          tabs[currentTab].datePicker}
      </div>
    </>
  );
};

export default Tabs;
