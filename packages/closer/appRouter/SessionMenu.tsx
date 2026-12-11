'use client';

import Link from 'next/link';

import { useEffect, useState } from 'react';

import MenuContainer from '../components/MenuContainer';
import ProfilePhoto from '../components/ProfilePhoto';
import LinkButton from '../components/ui/LinkButton';
import NavLink from '../components/ui/NavLink';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
} from '../utils/authStorage';
import type { PageMenuSection } from '../utils/pageMenu';
import { SIGNED_OUT_EVENT } from './sessionEvents';

export type HeaderCta = { href: string; label: string } | null;

type Member = {
  _id?: string;
  slug?: string;
  screenname?: string;
  photo?: string;
  roles?: string[];
};

/** The header's right side: the page is static, so who is signed in is found out here, after load. */
export default function SessionMenu({
  visitorCta,
  memberCta,
  sections,
}: {
  visitorCta: HeaderCta;
  memberCta: HeaderCta;
  sections: PageMenuSection[];
}) {
  const t = useTranslations();
  const [member, setMember] = useState<Member | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);

  useEffect(() => {
    if (!getAccessToken() && !getRefreshToken()) return;
    // Imported only for a stored session, so a signed-out visitor never downloads the API client.
    import('../utils/users')
      .then(({ fetchMe }) => fetchMe())
      .then(
        (user) => setMember(user as Member),
        () => setMember(null),
      );
  }, []);

  const signOut = async () => {
    const [
      { revokeRefreshToken },
      { clearInteractionSession },
      { initPostHog, resetUser },
    ] = await Promise.all([
      import('../utils/authRefresh'),
      import('../utils/interactionSession'),
      import('../utils/posthog'),
    ]);
    // Revoke server-side first, while the tokens are still stored.
    await revokeRefreshToken();
    clearTokens();
    clearInteractionSession();
    // Start PostHog first, or a persisted identity would come back when Deferred starts it.
    initPostHog();
    resetUser();
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    setMember(null);
    setIsOpen(false);
  };

  const cta = member ? memberCta : visitorCta;
  const itemClass = 'block py-1 hover:bg-accent-light px-2 rounded text-black';

  return (
    <>
      {cta ? (
        <LinkButton
          href={cta.href}
          size="small"
          variant="primary"
          className="w-auto"
        >
          {cta.label}
        </LinkButton>
      ) : null}
      {member ? (
        <Link
          href={`/members/${member.slug}`}
          title="View profile"
          className="hidden md:flex md:flex-row items-center z-0"
        >
          <ProfilePhoto user={member} size="10" />
        </Link>
      ) : null}
      <div className="ml-4 pr-4 flex-shrink-0">
        <MenuContainer isOpen={isOpen} toggleNav={() => setIsOpen(!isOpen)}>
          {!isOpen ? null : (
            <nav>
              {member ? (
                <div className="flex flex-col gap-1">
                  <Link href={`/members/${member.slug}`} className={itemClass}>
                    {member.screenname}
                  </Link>
                  {/* Same roles the full member menu shows Dashboard to. */}
                  {member.roles?.some((role) =>
                    ['admin', 'team'].includes(role),
                  ) ? (
                    <Link href="/dashboard" className={itemClass}>
                      {t('navigation_dashboard')}
                    </Link>
                  ) : null}
                  <Link href="/settings" className={itemClass}>
                    {t('menu_group_settings')}
                  </Link>
                </div>
              ) : (
                <div className="pt-4 pb-6 relative rounded-lg border-3 flex flex-col gap-3">
                  <p className="mb-4 text-center">
                    {t('navigation_sign_in_cta')}
                  </p>
                  <NavLink href="/signup">{t('navigation_signup')}</NavLink>
                  <Link href="/login" className={`${itemClass} text-center`}>
                    {t('navigation_sign_in')}
                  </Link>
                </div>
              )}
              <div className="flex flex-col gap-4 mt-4">
                {sections.map((section) => (
                  <div key={section.label} className="mb-1">
                    {section.items.length === 1 ? (
                      <Link href={section.items[0].url} className={itemClass}>
                        {section.items[0].label}
                      </Link>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="w-full flex items-center justify-between py-1 px-2 font-medium select-none"
                          aria-expanded={openSection === section.label}
                          onClick={() =>
                            setOpenSection(
                              openSection === section.label
                                ? null
                                : section.label,
                            )
                          }
                        >
                          <span>{section.label}</span>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              openSection === section.label ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {openSection === section.label ? (
                          <div className="pl-2 border-l border-gray-200 ml-2">
                            {section.items.map((item) => (
                              <Link
                                key={item.url}
                                href={item.url}
                                className={itemClass}
                              >
                                {item.label}
                              </Link>
                            ))}
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                ))}
                {member ? (
                  <button
                    type="button"
                    onClick={signOut}
                    className={`${itemClass} text-left`}
                  >
                    {t('navigation_sign_out')}
                  </button>
                ) : null}
              </div>
            </nav>
          )}
        </MenuContainer>
      </div>
    </>
  );
}
