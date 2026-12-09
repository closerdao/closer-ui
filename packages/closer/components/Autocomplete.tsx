import { useState } from 'react';

import { useTranslations } from 'next-intl';

import type { User } from '../contexts/auth/types';
import { type UserWhere, fetchUsers } from '../utils/users';

type Selected = Pick<User, '_id'>;

interface Props {
  where?: UserWhere;
  placeholder?: string;
  value?: Selected[];
  onChange?: (value: Selected[], option: User, action: 'ADD') => void;
}

const Autocomplete = ({
  where = {},
  placeholder = 'Start typing...',
  value = [],
  onChange = () => {},
}: Props) => {
  const t = useTranslations();

  const [search, setSearch] = useState('');
  const [pastSearch, setPastSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(false);
  const [options, setOptions] = useState<User[] | null>(null);
  const [error, setErrors] = useState<string | false>(false);

  const textSearch = async (text: string) => {
    setSearch(text);

    if (text === pastSearch) {
      return;
    }

    setLoading(true);
    try {
      const results = await fetchUsers({
        where: { ...where, _search: text },
        sort_by: '-created',
      });
      setOptions(results);
      setPastSearch(text);
      setLoading(false);
    } catch (err) {
      console.log('Load error', err);
      setErrors((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <div className="autocomplete">
      <input
        value={search}
        placeholder={placeholder}
        onChange={(e) => {
          textSearch(e.target.value);
        }}
        onFocus={() => setActive(true)}
      />
      {error && <div className="validation-error">{error}</div>}
      {active && (
        <div className="autocomplete-results">
          <a
            href="#"
            className="close"
            onClick={(e) => {
              e.preventDefault();
              setActive(false);
            }}
          >
            {t('autocomplete_close')}
          </a>
          {loading && <div className="loading">loading...</div>}
          {options && options.length > 0 ? (
            <div className="results">
              {options
                .filter((o) => !value.map((v) => v._id).includes(o._id))
                .map((option) => (
                  <a
                    href="#"
                    key={option._id}
                    onClick={(e) => {
                      e.preventDefault();
                      setSearch('');
                      onChange(value.concat(option), option, 'ADD');
                    }}
                    className="user-preview"
                  >
                    <figure className="profile-photo"></figure>
                    <span>{option.screenname}</span>
                  </a>
                ))}
            </div>
          ) : (
            <p>{t('autocomplete_no_results')}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default Autocomplete;
