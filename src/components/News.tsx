import type { AlertItem, NewsItem } from '../data/types';
import { currentSession } from '../lib/auth';
import { formatAge, formatPct, formatPositions } from '../lib/format';
import { canSummarise } from '../lib/newsDetail';
import { safeHref } from '../lib/safeUrl';
import { ExternalLink } from './ExternalLink';
import { NewsDetailBox } from './NewsDetail';

// News texts are always rendered as plain text (JSX escapes), never as HTML.

export function AlertCard({ alert }: { alert: AlertItem }) {
  return (
    <section class="alert" aria-labelledby="alert-title">
      <h2 class="alert__title" id="alert-title">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3 L22 20 H2 Z" />
          <path d="M12 10 V14" />
          <path d="M12 17 V17.1" />
        </svg>
        Auffällig · Schwelle {formatPct(alert.thresholdPct, 0)} unterschritten
      </h2>
      <div class="alert__row">
        <span class="alert__name">{alert.name}</span>
        <span class="alert__change">{formatPct(alert.changePct, 1)}</span>
      </div>
      <p class="alert__text">{alert.summary}</p>
      {alert.url && <ExternalLink href={alert.url}>Zum Original ↗</ExternalLink>}
    </section>
  );
}

export function NewsList({ title, items, now }: { title: string; items: NewsItem[]; now: Date }) {
  const signedIn = !!currentSession();
  return (
    <section class="section">
      <h2>{title}</h2>
      {items.length === 0 && <p class="block-state">Gerade keine neuen Meldungen zu deinen Themen.</p>}
      {items.map((n) => (
        <article key={n.id} class="news">
          <div class="news__count" aria-label={n.positions ? `betrifft ${formatPositions(n.positions)}` : 'allgemeine Marktmeldung'}>
            {n.positions || '–'}
          </div>
          <div class="news__body">
            <span class="news__topic">
              {n.topic} <span>· {n.positions ? formatPositions(n.positions) : 'allgemein'}</span>
            </span>
            <h3 class="news__title">
              {n.title}
            </h3>
            <p class="news__summary">{n.headlineOnly ? `Nur Überschrift verfügbar. ${n.summary}` : n.summary}</p>
            {signedIn && canSummarise(n.id) && <NewsDetailBox id={n.id} initial={n.detail} />}
            <span class="news__foot">
              <span class="muted">
                {n.source} · {formatAge((now.getTime() - n.publishedAt.getTime()) / 60000)}
              </span>
              <a href={safeHref(n.url)} target="_blank" rel="noopener noreferrer">
                Original ↗<span class="visually-hidden"> ({n.source})</span>
              </a>
            </span>
          </div>
        </article>
      ))}
    </section>
  );
}
