import type { ComponentChildren } from 'preact';

/** Labelled form field with its error below. */
export function Field({ label, error, children }: { label: string; error?: string; children: ComponentChildren }) {
  return (
    <label class="field">
      <span class="field__label">{label}</span>
      {children}
      {error && <span class="form-error">{error}</span>}
    </label>
  );
}
