/**
 * Browse language filter + card indicators.
 * Confirmed `event.languages` wins when set; otherwise infer lightly from title/description/tags.
 *
 * Mandarin vs Cantonese are separate options. Tag both only when the provider names both
 * (e.g. "Mandarin/Cantonese"). Bare "Chinese" / 中文 infers Mandarin only.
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
    id: 'mandarin',
    label: 'Mandarin 普通话',
    chipLabel: 'Mandarin',
    badge: '中',
    matchTokens: ['mandarin', 'chinese', '中文', '中英', '普通话', '普通話', '國語'],
  },
  {
    id: 'cantonese',
    label: 'Cantonese 廣東話',
    chipLabel: 'Cantonese',
    badge: '粵',
    matchTokens: ['cantonese', '粵語', '广东话', '廣東話', '廣東'],
  },
  {
    id: 'spanish',
    label: 'Spanish Español',
    chipLabel: 'Spanish',
    badge: 'ES',
    matchTokens: ['spanish', 'español', 'espanol', 'bilingüe', 'bilingue'],
  },
  {
    id: 'russian',
    label: 'Russian Русский',
    chipLabel: 'Russian',
    badge: 'РУ',
    matchTokens: ['russian', 'русский', 'русск'],
  },
  {
    id: 'japanese',
    label: 'Japanese 日本語',
    chipLabel: 'Japanese',
    badge: '日',
    matchTokens: ['japanese', '日本語'],
  },
  {
    id: 'hebrew',
    label: 'Hebrew עברית',
    chipLabel: 'Hebrew',
    badge: 'עב',
    matchTokens: ['hebrew', 'עברית'],
  },
  {
    id: 'hindi',
    label: 'Hindi हिन्दी',
    chipLabel: 'Hindi',
    badge: 'हि',
    matchTokens: ['hindi', 'हिन्दी'],
  },
  {
    id: 'french',
    label: 'French Français',
    chipLabel: 'French',
    badge: 'FR',
    matchTokens: ['french', 'français', 'francais'],
  },
  {
    id: 'asl',
    label: 'ASL',
    chipLabel: 'ASL',
    badge: 'ASL',
    // Narrow tokens only — bare "asl" matches SCCLD accessibility boilerplate "(ex. ASL)".
    matchTokens: ['asl for', 'baby sign', 'american sign language', 'signs and rhymes'],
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
 * Languages present on at least one event, in filter-option order.
 * Used to hide empty language filter choices.
 */
export function collectAvailableEventLanguages(
  events: LanguageAwareCopy[],
): EventLanguageId[] {
  const present = new Set<EventLanguageId>()
  for (const event of events) {
    for (const id of resolveEventLanguages(event)) {
      present.add(id)
    }
  }
  return BROWSE_LANGUAGE_OPTIONS.map((option) => option.id).filter((id) => present.has(id))
}

/** Language chip/panel is useful only when a non-English program exists in the pool. */
export function shouldShowLanguageFilter(available: EventLanguageId[]): boolean {
  return available.some((id) => id !== 'english')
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
