import type { ComponentChildren } from 'preact';
import { safeHref } from '../lib/safeUrl';

export function ExternalLink({ href, children, class: className = 'link-strong' }: { href: string; children: ComponentChildren; class?: string }) {
  return (
    <a class={className} href={safeHref(href)} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
