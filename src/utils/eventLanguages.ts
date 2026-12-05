/**
 * Browse language filter + card indicators.
 * Confirmed `event.languages` wins when set; otherwise infer lightly from title/description/tags.
 */

export const BROWSE_LANGUAGE_OPTIONS = [
  {
    id: 'english',
    label: 'English',
    chipLabel: 'English',
    badge: 'EN',
    matchTokens: ['english'],
  },
  {
    id: 'chinese',
    label: 'Chinese 中文',
    chipLabel: 'Chinese',
    badge: '中文',
    matchTokens: ['chinese', 'mandarin', 'cantonese', '中文', '中英', '雙語'],
  },
  {
    id: 'spanish',
    label: 'Spanish Español',
    chipLabel: 'Spanish',
    badge: 'ES',
    matchTokens: ['spanish', 'español', 'espanol', 'bilingüe', 'bilingue'],
  },
] as const

export type EventLanguageId = (typeof BROWSE_LANGUAGE_OPTIONS)[number]['id']

export type LanguageAwareCopy = {
  title?: string
  description?: string
  categoryTags?: string[]
  /** Confirmed languages from schema / editor — preferred over inference. */
  languages?: EventLanguageId[]
}

export function languageOptionById(id: EventLanguageId) {
  return BROWSE_LANGUAGE_OPTIONS.find((option) => option.id === id)!
}

export function getBrowseLanguageChipLabel(languages: EventLanguageId[]): string {
  if (languages.length === 0) return 'Language'
  if (languages.length === 1) return languageOptionById(languages[0]).chipLabel
  return 'Language'
}

export function resolveEventLanguages(event: LanguageAwareCopy): EventLanguageId[] {
  if (event.languages && event.languages.length > 0) {
    return [...event.languages]
  }

  const haystack =
    `${event.title ?? ''} ${event.description ?? ''} ${(event.categoryTags ?? []).join(' ')}`.toLowerCase()

  const matched = BROWSE_LANGUAGE_OPTIONS.filter((option) =>
    option.matchTokens.some((token) => haystack.includes(token.toLowerCase())),
  ).map((option) => option.id)

  if (matched.length === 0) return ['english']

  // Hosts often say "bilingual" without restating English.
  if (/\bbilingual\b|雙語|bilingüe|bilingue/.test(haystack) && !matched.includes('english')) {
    return ['english', ...matched]
  }

  return matched
}

/** Selected languages OR against the event’s confirmed/inferred list. Empty = Any. */
export function eventMatchesLanguageFilter(
  event: LanguageAwareCopy,
  selected: EventLanguageId[],
): boolean {
  if (selected.length === 0) return true
  const eventLanguages = resolveEventLanguages(event)
  return selected.some((id) => eventLanguages.includes(id))
}

/**
 * Lightweight card badge for non-English or multi-language programs.
 * English-only returns null.
 */
export function getEventLanguageBadgeLabel(event: LanguageAwareCopy): string | null {
  const languages = resolveEventLanguages(event)
  if (languages.length === 1 && languages[0] === 'english') return null
  return languages.map((id) => languageOptionById(id).badge).join(' · ')
}
