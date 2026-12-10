import { useEffect, useMemo, useState } from 'react';

import type { Map as ImmutableMap } from 'immutable';
import { useTranslations } from 'next-intl';

import { usePlatform } from '../contexts/platform';
import models from '../models';
import {
  type ApplicationWhere,
  loadApplicationCount,
  loadApplications,
  patchApplication,
} from '../utils/applications';
import Pagination from './Pagination';
import TimeSince from './TimeSince';

interface Props {
  status?: string;
  managedBy?: string;
  limit?: number;
}

const ApplicationList = ({ status = 'open', managedBy, limit = 10 }: Props) => {
  const t = useTranslations();

  const { platform } = usePlatform();
  const [page, setPage] = useState(1);
  const [error, setErrors] = useState<string | false>(false);
  const filter = useMemo(
    (): { where: ApplicationWhere; limit: number; page: number } => ({
      where: { status },
      limit,
      page,
    }),
    [status, limit, page],
  );
  if (managedBy) {
    filter.where.managedBy = { $in: [managedBy] };
  }
  const applications = platform.application.find(filter);

  const updateApplication = async (
    id: string,
    status: string,
    app: Record<string, unknown> = {},
  ) => {
    try {
      await patchApplication(platform, id, { ...app, status });
    } catch (err) {
      console.error(err);
      setErrors((err as Error).message);
    }
  };

  const loadData = async () => {
    try {
      loadApplicationCount(platform, filter);
      loadApplications(platform, filter);
    } catch (err) {
      console.log('Load error', err);
      setErrors((err as Error).message);
    }
  };

  useEffect(() => {
    loadData();
  }, [platform, filter]);

  return (
    <div className="application-list grid gap-4">
      {error && <div className="validation-error">{error}</div>}
      {applications && applications.count() > 0 ? (
        applications.map((app: ImmutableMap<string, any>) => {
          const application = platform.application.findOne(app.get('_id'));

          return (
            <div
              key={application.get('_id')}
              className="application-preview card"
            >
              <div className="card-title">
                <h3>{application.get('name')}</h3>
                <div>
                  <TimeSince time={application.get('created')} />{' '}
                  <span className="tag">{application.get('status')}</span>
                </div>
              </div>
              <div className="card-body">
                {models.application.map(({ label, name }) => (
                  <div key={name} className="mb-2">
                    <p>
                      <i className="text-gray-500">{label}</i>
                      <br />
                      {application.get(name)}
                    </p>
                  </div>
                ))}
                {application.fields &&
                  Object.keys(application.fields).map((field) => (
                    <div key={field} className="mb-2">
                      <p>
                        <i className="text-gray-500">{field}</i>
                        <br />
                        {application.get(field)}
                      </p>
                    </div>
                  ))}
              </div>
              {application.get('status') === 'conversation' && (
                <div className="card-footer">
                  <i>
                    {t('application_list_conversation')}{' '}
                    <b>{application.get('name')}</b>?
                  </i>
                </div>
              )}
              <div className="card-footer flex flex-row justify-between items-center">
                {application.get('status') === 'open' ? (
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      updateApplication(application.get('_id'), 'conversation');
                    }}
                    className="btn-primary mr-4"
                  >
                    {t('application_list_start_conversation')}
                  </button>
                ) : application.get('status') === 'conversation' ? (
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      updateApplication(application.get('_id'), 'approved', {});
                    }}
                    className="btn-primary mr-4"
                  >
                    {t('application_list_approve')}
                  </button>
                ) : (
                  <span />
                )}
                {application.get('status') === 'rejected' && (
                  <a
                    className="text-red-400"
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      updateApplication(application.get('_id'), 'open');
                    }}
                  >
                    {t('application_list_reopen')}
                  </a>
                )}
              </div>
            </div>
          );
        })
      ) : (
        <p className="py-4">No applications.</p>
      )}

      <Pagination
        loadPage={(page: number) => {
          setPage(page);
          loadData();
        }}
        page={page}
        limit={limit}
        total={platform.application.findCount(filter)}
      />
    </div>
  );
};
export default ApplicationList;
