import {
  BROWSE_LANGUAGE_OPTIONS,
  type EventLanguageId,
} from '../../utils/eventLanguages'

interface LanguageFilterOptionsProps {
  selected: EventLanguageId[]
  onChange: (languages: EventLanguageId[]) => void
  /** Compact list rows for popover / sheet (default). */
  variant?: 'list' | 'pills'
  /**
   * When set, only these languages are listed (still in catalog option order).
   * Omit to show the full option list.
   */
  availableLanguages?: EventLanguageId[]
}

export function LanguageFilterOptions({
  selected,
  onChange,
  variant = 'list',
  availableLanguages,
}: LanguageFilterOptionsProps) {
  const options =
    availableLanguages == null
      ? BROWSE_LANGUAGE_OPTIONS
      : BROWSE_LANGUAGE_OPTIONS.filter((option) => availableLanguages.includes(option.id))

  function toggle(id: EventLanguageId) {
    onChange(
      selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id],
    )
  }

  if (variant === 'pills') {
    return (
      <div className="pill-wrap">
        {options.map((option) => {
          const isSelected = selected.includes(option.id)
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
              className={`pill-select ${isSelected ? 'pill-select-active' : ''}`.trim()}
              aria-pressed={isSelected}
            >
              <span className="pill-select__label">{option.label}</span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={() => onChange([])}
        className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[15px] hover:bg-surface-muted ${
          selected.length === 0 ? 'bg-surface-muted font-semibold' : ''
        }`}
      >
        <span>Any language</span>
      </button>
      {options.map((option) => {
        const isSelected = selected.includes(option.id)
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => toggle(option.id)}
            aria-pressed={isSelected}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[15px] hover:bg-surface-muted ${
              isSelected ? 'bg-surface-muted font-semibold' : ''
            }`}
          >
            <span>{option.label}</span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                isSelected ? 'border-charcoal bg-charcoal' : 'border-border'
              }`}
              aria-hidden
            >
              {isSelected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
