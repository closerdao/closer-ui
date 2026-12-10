import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

import { useState } from 'react';

import TurnstileWidget from '../../components/TurnstileWidget';
import { Button, ErrorMessage, Input } from '../../components/ui';
import Heading from '../../components/ui/Heading';

import { useTranslations } from 'next-intl';

import { useAuth } from '../../contexts/auth';
import {
  createTurnstileHandlers,
  isTurnstileSubmitEnabled,
} from '../../utils/turnstile.helpers';

const SetPasswordScreen = () => {
  const t = useTranslations();
  const router = useRouter();
  const { completeRegistration, updatePassword, isAuthenticated, error } =
    useAuth();
  const [password, setPassword] = useState('');
  const [screenname, setName] = useState('');
  const [actionCompleted, setActionCompleted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const isInviteSignup =
    !router.query.reset_token && !!router.query.signup_token;
  let tokenContent: {
    screenname?: string;
    email?: string;
  } = {};

  if (router.query.signup_token) {
    try {
      const signupToken = router.query.signup_token as string;
      tokenContent = JSON.parse(
        Buffer.from(signupToken.split('.')[1], 'base64').toString('utf-8'),
      );
    } catch (err) {
      console.log('Failed to parse token:', err);
    }
  }

  return (
    <>
      <Head>
        <title>{t('login_set_password_title')}</title>
      </Head>

      <main className="w-full flex justify-center py-20">
        <section className="w-96">
          {isAuthenticated && router.query.signup_token ? (
            <div className="">{t('login_set_password_signout')}</div>
          ) : actionCompleted ? (
            <div className="flex flex-col gap-6">
              <p>{t('login_set_password_success')}</p>
              <Link
                href="/login"
                className="block text-center bg-accent rounded-full px-6 py-3 text-white uppercase"
              >
                {t('login_set_password_link')}
              </Link>
            </div>
          ) : router.query.signup_token || router.query.reset_token ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (router.query.reset_token) {
                  updatePassword(
                    router.query.reset_token as string,
                    password,
                    () => setActionCompleted(true),
                  );
                } else if (router.query.signup_token) {
                  completeRegistration(
                    router.query.signup_token as string,
                    {
                      password,
                      screenname,
                      turnstileToken,
                    },
                    // An invited village owner lands on the village they
                    // just claimed rather than the homepage.
                    ({ claimedVillages }) =>
                      router.push(
                        claimedVillages.length
                          ? `/villages/${claimedVillages[0]}`
                          : '/',
                      ),
                  );
                }
              }}
              className="flex flex-col gap-6"
            >
              <Heading className="mb-8">
                {t('login_set_password_registration')}
              </Heading>

              <div className="flex flex-col gap-4">
                {tokenContent && tokenContent.email && (
                  <p className="mb-4">
                    <i>
                      {t('login_set_password_registration_email')}{' '}
                      <b>{tokenContent.email}</b>.
                    </i>
                  </p>
                )}
                {tokenContent &&
                  !tokenContent.screenname &&
                  router.query.signup_token && (
                    <>
                      <Input
                        label={t('login_set_password_registration_name')}
                        value={screenname}
                        onChange={(e) => setName(e.target.value)}
                        placeholder=""
                      />
                    </>
                  )}
                <div>
                  <Input
                    label={t('login_set_password_registration_password')}
                    value={password}
                    type="password"
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder=""
                  />
                </div>
              </div>
              {error && <ErrorMessage error={error} />}
              {isInviteSignup && (
                <TurnstileWidget
                  action="signup"
                  {...createTurnstileHandlers(setTurnstileToken)}
                />
              )}
              <Button
                isEnabled={
                  !isInviteSignup || isTurnstileSubmitEnabled(turnstileToken)
                }
              >
                {t('login_set_password_registration')}
              </Button>
            </form>
          ) : (
            <div className="card">
              {t('login_set_password_registration_error')}
            </div>
          )}
        </section>
      </main>
    </>
  );
};

SetPasswordScreen.getInitialProps = async () => {
  try {
    return {};
  } catch {
    return {};
  }
};

export default SetPasswordScreen;
