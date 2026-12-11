import Link from 'next/link';

import EventPreview from '../components/EventPreview';
import Heading from '../components/ui/Heading';

import { ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import type { Event } from '../types';
import { type EventCard, REVALIDATE_SECONDS, loadEventCards } from './server';

/** `components/UpcomingEventsIntro` on the server: the cards are in the HTML, and the browser never asks the API for them. */
export default async function UpcomingEvents({ appName }: { appName: string }) {
  // Rounded to the cache window so every render in it asks for the same thing and hits the cache.
  const windowMs = REVALIDATE_SECONDS * 1000;
  const endAfter = new Date(
    Math.floor(Date.now() / windowMs) * windowMs,
  ).toISOString();
  const [t, events] = await Promise.all([
    getTranslations(),
    loadEventCards({ endAfter, limit: 2, sortBy: 'start' }),
  ]);
  if (!events.length) return null;
  const intro = t('events_upcoming_intro', { appName });

  return (
    <section className="bg-white py-24 md:py-32 border-t border-gray-200">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid md:grid-cols-[minmax(0,340px)_1fr] md:gap-16 lg:gap-20 items-start">
          <div className="text-center md:text-left mb-10 md:mb-0">
            <Heading
              display
              level={2}
              className="mb-6 text-2xl md:text-3xl normal-case font-normal text-gray-900 tracking-tight"
            >
              {t('events_upcoming_heading', { appName })}
            </Heading>
            {/* The base catalog has this key as an empty string. */}
            {intro && intro !== 'events_upcoming_intro' ? (
              <p className="mb-6 text-sm md:text-base text-gray-700 leading-relaxed font-light">
                {intro}
              </p>
            ) : null}
            <Link
              href="/events"
              prefetch={false}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-accent hover:bg-accent-dark text-white rounded-lg text-sm font-medium transition-colors"
            >
              {t('events_see_all')}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="min-w-0 max-w-6xl">
            <div
              role="list"
              className="grid gap-6 md:gap-8 md:grid-cols-2 md:justify-start"
            >
              {events.map((event: EventCard) => (
                <EventPreview
                  key={String(event._id)}
                  event={event as unknown as Event}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
