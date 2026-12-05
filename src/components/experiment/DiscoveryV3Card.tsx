import { Link } from 'react-router-dom'
import type { Event } from '../../types/event'
import { EventImage } from '../EventImage'
import { SaveHeartButton } from '../saved/SaveHeartButton'
import {
  DiscoveryCardBody,
  discoveryCardBodyLayoutClass,
  type DiscoveryCardBodyLayout,
} from './DiscoveryCardBody'

export type { DiscoveryCardBodyLayout } from './DiscoveryCardBody'

import type { SeasonalBadgeIcon } from '../SeasonalBadgeIcon'
import { SeasonalBadgeIcon as SeasonalBadgeIconGlyph } from '../SeasonalBadgeIcon'

export type DiscoveryBadgeData = {
  kind: 'seasonal'
  label: string
  icon?: SeasonalBadgeIcon
}

/** @deprecated Seasonal labels are already short editorial picks. */
export function formatDiscoveryBadgeLabel(label: string): string {
  return label
}

/** Narrow cards — keep type pillar on one row */
export function formatDiscoveryTypePillarLabel(type: string): string {
  if (type === 'Festivals & Community') return 'Festival'
  return type
}

export interface DiscoveryV3CardData {
  title: string
  when: string
  location: string
  city: string
  type: string
  age: string
  cost: string
  imageUrl: string
  badge: DiscoveryBadgeData | null
}

interface DiscoveryV3CardProps extends DiscoveryV3CardData {
  href?: string
  event?: Event
  onClick?: () => void
  selected?: boolean
  hovered?: boolean
  compactPillars?: boolean
  bodyLayout?: DiscoveryCardBodyLayout
  /** Compact horizontal layout for mobile map preview sheet. */
  density?: 'default' | 'map-sheet'
  /** Unbolded venue suffix after the card title. */
  titleVenue?: string | null
  /** Optional ` · venue` after date · time. */
  datetimeVenue?: string | null
  /** Dedicated venue row under a 2-line reserved title. Card-only. */
  showVenueBelowTitle?: boolean
  venueLine?: string | null
  /** Inline venue at 390px+, dedicated row below 390. Card-only. */
  venueResponsive?: boolean
  /** Heart overlay on the image. Default on. */
  showSaveHeart?: boolean
  /** Soft day pill on media (e.g. TODAY). Saved-only. */
  mediaDayLabel?: string | null
  /** Lightweight language indicator for non-English / multi-language programs. */
  languageBadge?: string | null
}

export function DiscoveryBadge({
  badge,
}: {
  badge: DiscoveryBadgeData
}) {
  return (
    <span
      className={['lem-disc-badge', 'lem-disc-badge--seasonal', 'lem-disc-badge--v3'].join(' ')}
      aria-label={badge.label}
    >
      {badge.icon ? (
        <SeasonalBadgeIconGlyph icon={badge.icon} className="seasonal-badge__icon" />
      ) : null}
      {formatDiscoveryBadgeLabel(badge.label)}
    </span>
  )
}

function DiscoveryV3CardContent({
  title,
  when,
  location,
  city,
  type,
  age,
  cost,
  imageUrl,
  badge,
  event,
  compactPillars = false,
  bodyLayout = 'venue-line',
  density = 'default',
  titleVenue = null,
  datetimeVenue = null,
  showVenueBelowTitle = false,
  venueLine = null,
  venueResponsive = false,
  showSaveHeart = true,
  mediaDayLabel = null,
  languageBadge = null,
}: DiscoveryV3CardProps) {
  const isMapSheet = density === 'map-sheet'
  const dayPill = mediaDayLabel?.trim() || null
  const languageLabel = languageBadge?.trim() || null

  return (
    <>
      <div
        className={[
          'card-listing-media',
          'relative',
          isMapSheet ? 'discovery-v3-event-card__media--map-sheet' : null,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {event ? (
          <EventImage event={event} className="card-listing-image" />
        ) : (
          <img
            src={imageUrl}
            alt=""
            className="card-listing-image"
            loading="lazy"
            decoding="async"
          />
        )}
        {dayPill ? (
          <span className="saved-card-day-pill" aria-hidden>
            {dayPill}
          </span>
        ) : null}
        {languageLabel && !isMapSheet ? (
          <span className="lem-disc-language-badge" title={languageLabel}>
            {languageLabel}
          </span>
        ) : null}
        {badge ? <DiscoveryBadge badge={badge} /> : null}
        {showSaveHeart && event?.id ? (
          <SaveHeartButton
            eventId={event.id}
            variant={isMapSheet ? 'map-sheet' : 'card'}
            saveSurface={isMapSheet ? 'browse_map' : 'browse_list'}
          />
        ) : null}
      </div>
      <DiscoveryCardBody
        when={when}
        title={title}
        location={location}
        city={city}
        type={type}
        age={age}
        cost={cost}
        layout={bodyLayout}
        compactPillars={compactPillars}
        titleVenue={titleVenue}
        datetimeVenue={datetimeVenue}
        showVenueBelowTitle={showVenueBelowTitle}
        venueLine={venueLine}
        venueResponsive={venueResponsive}
        bodyClassName={
          isMapSheet
            ? 'discovery-v3-event-card__body discovery-v3-event-card__body--map-sheet'
            : 'discovery-v3-event-card__body'
        }
      />
    </>
  )
}

export function DiscoveryV3Card(props: DiscoveryV3CardProps) {
  const {
    href,
    bodyLayout = 'venue-line',
    onClick,
    selected = false,
    hovered = false,
    density = 'default',
  } = props
  const cardClass = [
    'card-listing',
    'group',
    'discovery-event-card',
    'discovery-v3-event-card',
    density === 'map-sheet' ? 'discovery-v3-event-card--map-sheet card-listing--map-preview-sheet' : '',
    discoveryCardBodyLayoutClass(bodyLayout),
    props.showVenueBelowTitle ? 'discovery-v3-event-card--venue-below-title venue-line-fixed' : '',
    props.venueResponsive ? 'venue-responsive' : '',
    selected ? 'card-listing--selected' : '',
    hovered ? 'card-listing--hovered' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const card = href ? (
    <Link
      to={href}
      className={cardClass}
      onClick={(clickEvent) => {
        if (!onClick) return
        clickEvent.preventDefault()
        onClick()
      }}
    >
      <DiscoveryV3CardContent {...props} />
    </Link>
  ) : (
    <article className={cardClass} onClick={onClick}>
      <DiscoveryV3CardContent {...props} />
    </article>
  )

  if (props.venueResponsive) {
    return <div className="venue-cq">{card}</div>
  }

  return card
}
