import Button from '@app/components/Common/Button';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import useToasts from '@app/hooks/useToasts';
import defineMessages from '@app/utils/defineMessages';
import {
  ArrowDownOnSquareIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import type { LetterboxdSettings } from '@server/lib/settings';
import axios from 'axios';
import { Field, Form, Formik } from 'formik';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import useSWR, { mutate } from 'swr';

const messages = defineMessages('components.Settings.SettingsLetterboxd', {
  letterboxdSettings: 'Letterboxd Settings',
  letterboxdSettingsDescription:
    'Enable Letterboxd watchlist and custom list integration. Users can set their Letterboxd username in their profile settings.',
  enableLetterboxd: 'Enable Letterboxd Integration',
  flaresolverrUrl: 'FlareSolverr URL',
  flaresolverrUrlTip:
    'Optional FlareSolverr endpoint (e.g. http://flaresolverr:8191) to bypass Cloudflare protection on Letterboxd.',
  save: 'Save Changes',
  saving: 'Saving…',
  syncNow: 'Sync Now',
  syncing: 'Syncing…',
  toastSaveSuccess: 'Letterboxd settings saved successfully!',
  toastSaveError: 'Failed to save Letterboxd settings.',
  toastSyncStarted: 'Letterboxd sync started in the background.',
  toastSyncFailed: 'Failed to start Letterboxd sync.',
});

const SettingsLetterboxd = () => {
  const intl = useIntl();
  const { addToast } = useToasts();
  const [isSyncing, setIsSyncing] = useState(false);

  const {
    data,
    error,
    mutate: revalidate,
  } = useSWR<LetterboxdSettings>('/api/v1/settings/letterboxd');

  if (!data && !error) {
    return <LoadingSpinner />;
  }

  if (!data) {
    return null;
  }

  const triggerSync = async () => {
    setIsSyncing(true);
    try {
      await axios.post('/api/v1/settings/letterboxd/sync');
      addToast(intl.formatMessage(messages.toastSyncStarted), {
        autoDismiss: true,
        appearance: 'success',
      });
    } catch {
      addToast(intl.formatMessage(messages.toastSyncFailed), {
        autoDismiss: true,
        appearance: 'error',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="mt-10">
      <div className="mb-6">
        <h3 className="heading">
          {intl.formatMessage(messages.letterboxdSettings)}
        </h3>
        <p className="description">
          {intl.formatMessage(messages.letterboxdSettingsDescription)}
        </p>
      </div>
      <Formik
        initialValues={{
          enabled: data.enabled ?? false,
          flaresolverrUrl: data.flaresolverrUrl ?? 'http://flaresolverr:8191',
        }}
        enableReinitialize
        onSubmit={async (values) => {
          try {
            await axios.post('/api/v1/settings/letterboxd', {
              enabled: values.enabled,
              flaresolverrUrl: values.flaresolverrUrl.trim(),
            });
            await revalidate();
            await mutate('/api/v1/settings/public');
            addToast(intl.formatMessage(messages.toastSaveSuccess), {
              autoDismiss: true,
              appearance: 'success',
            });
          } catch {
            addToast(intl.formatMessage(messages.toastSaveError), {
              autoDismiss: true,
              appearance: 'error',
            });
          }
        }}
      >
        {({ isSubmitting, values }) => (
          <Form className="section">
            <div className="form-row">
              <label htmlFor="letterboxdEnabled" className="checkbox-label">
                {intl.formatMessage(messages.enableLetterboxd)}
              </label>
              <div className="form-input-area">
                <Field type="checkbox" id="letterboxdEnabled" name="enabled" />
              </div>
            </div>
            <div className="form-row">
              <label htmlFor="flaresolverrUrl" className="text-label">
                <span>{intl.formatMessage(messages.flaresolverrUrl)}</span>
                <span className="label-tip">
                  {intl.formatMessage(messages.flaresolverrUrlTip)}
                </span>
              </label>
              <div className="form-input-area">
                <div className="form-input-field">
                  <Field
                    id="flaresolverrUrl"
                    name="flaresolverrUrl"
                    type="text"
                    placeholder="http://flaresolverr:8191"
                  />
                </div>
              </div>
            </div>
            <div className="actions">
              <div className="flex justify-end space-x-3">
                {values.enabled && (
                  <Button
                    buttonType="default"
                    type="button"
                    disabled={isSyncing}
                    onClick={triggerSync}
                  >
                    <ArrowPathIcon
                      className={isSyncing ? 'animate-spin' : ''}
                    />
                    <span>
                      {isSyncing
                        ? intl.formatMessage(messages.syncing)
                        : intl.formatMessage(messages.syncNow)}
                    </span>
                  </Button>
                )}
                <Button
                  buttonType="primary"
                  type="submit"
                  disabled={isSubmitting}
                >
                  <ArrowDownOnSquareIcon />
                  <span>
                    {isSubmitting
                      ? intl.formatMessage(messages.saving)
                      : intl.formatMessage(messages.save)}
                  </span>
                </Button>
              </div>
            </div>
          </Form>
        )}
      </Formik>
    </div>
  );
};

export default SettingsLetterboxd;
