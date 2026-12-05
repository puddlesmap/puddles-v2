/**
 * Host identity photos for events that lack their own imageUrl.
 *
 * Rules (see `.cursor/rules/event-images.mdc`):
 * 1. Event-specific image first
 * 2. Else this host/org identity photo
 * 3. Never another event’s flyer just because the venue matches
 */
export const EVENT_HOST_IMAGES: Record<string, string> = {
  // Linden Tree Books — store logo (not Staff Picks collage).
  'Linden Tree Books':
    'https://cdn.shoplightspeed.com/shops/611345/themes/10258/v/165078/assets/logo.png',
  // Cantor Arts Center — venue exterior when event flyer isn’t on museum.stanford.edu.
  'Cantor Arts Center':
    'https://upload.wikimedia.org/wikipedia/commons/6/6d/Iris_%26_B._Gerald_Cantor_Center_for_Visual_Arts%2C_Stanford%2C_California_-_20060728.jpg',
  // Sunnyvale Public Library: prefer activity-type clay fallbacks over the shared building photo.
  'Los Altos Library':
    'https://sccl.bibliocommons.com/events/uploads/images/full/9789d6ae7a5db8da406ba9e1d3837e1e/Early%20Learning%20%26%20Storytime.jpg',
  'Mountain View Public Library':
    'https://d68g328n4ug0e.cloudfront.net/data/feat_img/3989/8800/1738805385.png',
  'Magical Bridge Playground · Fair Oaks Park':
    'https://static.wixstatic.com/media/b287ea_66fff7ceec2e46bf9603d2a4fef94da4~mv2.jpg/v1/fit/w_1548,h_920,q_90/b287ea_66fff7ceec2e46bf9603d2a4fef94da4~mv2.jpg',
  'Magical Bridge Playground':
    'https://static.wixstatic.com/media/b287ea_66fff7ceec2e46bf9603d2a4fef94da4~mv2.jpg/v1/fit/w_1548,h_920,q_90/b287ea_66fff7ceec2e46bf9603d2a4fef94da4~mv2.jpg',
  'Unity Church · Music Together Palo Alto':
    'https://duy554ewuuwzm.cloudfront.net/photos/3/39/DMN_3989/image_vault/190319115534710_1.png',
  'Music Together Palo Alto':
    'https://duy554ewuuwzm.cloudfront.net/photos/3/39/DMN_3989/image_vault/190319115534710_1.png',
  'Downtown Mountain View':
    'https://upload.wikimedia.org/wikipedia/commons/b/b8/Castro_Street_Mountain_View_sidewalk.jpg',
  'Downtown Castro Street':
    'https://upload.wikimedia.org/wikipedia/commons/b/b8/Castro_Street_Mountain_View_sidewalk.jpg',
  'Downtown Los Altos':
    'https://upload.wikimedia.org/wikipedia/commons/2/2f/Los_Altos_Main_Street_2.jpg',
  'Civic Center Plaza':
    'https://upload.wikimedia.org/wikipedia/commons/9/95/City_Hall_of_Mountain_View_-_panoramio_-_Aleh_Haiko_%281%29.jpg',
  'Deer Hollow Farm':
    'https://upload.wikimedia.org/wikipedia/commons/7/73/Meadow_in_Rancho_San_Antonio_County_Park.jpg',
  'Heritage Park':
    'https://upload.wikimedia.org/wikipedia/commons/f/fc/Heritage_Park,_Mountain_View,_California,_Immigrant_House,_June_2019.jpg',
  'Rengstorff Park':
    'https://upload.wikimedia.org/wikipedia/commons/8/87/Rengstorff_House.jpg',
  'Elizabeth F. Gamble Garden':
    'https://www.gamblegarden.org/wp-content/uploads/2018/09/mini-pumpkins-890x890.jpg',
  'Gamble Garden':
    'https://www.gamblegarden.org/wp-content/uploads/2018/09/mini-pumpkins-890x890.jpg',
  'Pioneer Park':
    'https://upload.wikimedia.org/wikipedia/commons/3/31/Pioneer_Memorial_Park%2C_Mountain_View%2C_California%2C_July_2019.jpg',
  'Mountain View Center for the Performing Arts':
    'https://upload.wikimedia.org/wikipedia/commons/4/4d/Mountain_View_Center_for_the_Performing_Art_-_panoramio_-_Aleh_Haiko_%281%29.jpg',
  'Lemos Farm':
    'https://static.wixstatic.com/media/018359_04db1710209548419c54ad83a0b4d671~mv2.jpg',
  'Garin Regional Park':
    'https://www.ebparks.org/sites/default/files/16x9_Garin_Jerry%20Ting.jpg',
  'Ravenswood Historic Site':
    'https://upload.wikimedia.org/wikipedia/commons/6/62/Ravenswood_%28Livermore%2C_CA%29.JPG',
  'Meek Estate Park':
    'https://upload.wikimedia.org/wikipedia/commons/9/90/Meek_Mansion_%28Hayward%2C_CA%29.JPG',
  'Hidden Villa': 'https://www.hiddenvilla.org/wp-content/uploads/2026/03/hidden-villa-logo.jpg',
  Filoli: 'https://filoli.org/media/xbcltkxd/filoli-holiday-lights-inmenlo-11-20-2022-0194-6.jpg',
  // Holiday magic hosts — identity photos when event flyer is missing.
  'Cityline Sunnyvale':
    'https://cdn-files.eu.placewise.com/f/CNGNPRDQExoTY21zX2NvbXBvbmVudF9pbWFnZSIVaWQtMTc5MjE3MTMxNTk2NS02NzU3ON6C9VopFcPrJirhVqO_r_u0KoKV',
  'Lytton Plaza':
    'https://www.paloalto.gov/files/assets/public/v/1/community-services/special-events/tree-lighting-event-2026jpg.jpg',
  // Plaza de César Chávez / CITP: no shared host photo — prefer event flyer or clay
  // (screenshot heroes and civic exteriors mislead for markets/displays).
  'Vasona Lake County Park':
    'https://cdn.uploads.webconnex.com/180642/20%20%281%29.png?1793313955273',
  'Billy Jones Wildcat Railroad · Oak Meadow Park':
    'https://static.wixstatic.com/media/ac1bb4_23ec671624e04544875ac2ef042d4005%7Emv2.jpg/v1/fit/w_2500,h_1330,al_c/ac1bb4_23ec671624e04544875ac2ef042d4005%7Emv2.jpg',
  'Billy Jones Wildcat Railroad':
    'https://static.wixstatic.com/media/ac1bb4_23ec671624e04544875ac2ef042d4005%7Emv2.jpg/v1/fit/w_2500,h_1330,al_c/ac1bb4_23ec671624e04544875ac2ef042d4005%7Emv2.jpg',
  // Caltrain: tiny 258×258 graphic removed — use event imageUrl or clay until a larger official photo is approved.
  'Oshman Family JCC · Jeff Center':
    'https://uploads.tickettailorassets.com/v1/production/userfiles/xujsgje5beh6xnbt387a.jpg?_a=BAAHWXDQ',
  'Oshman Family JCC':
    'https://uploads.tickettailorassets.com/v1/production/userfiles/xujsgje5beh6xnbt387a.jpg?_a=BAAHWXDQ',
  'Jeff Center for Families':
    'https://uploads.tickettailorassets.com/v1/production/userfiles/xujsgje5beh6xnbt387a.jpg?_a=BAAHWXDQ',
  // Local-preview discovery hosts (official org / venue identity photos).
  EcoCenter:
    'https://upload.wikimedia.org/wikipedia/commons/b/b6/Palo_Alto_Baylands_January_2013_001.jpg',
  'Little Bookworm Chinese Library':
    'https://static.wixstatic.com/media/fbdb5b_176e691fc17e4ac7a511233562026f5a%7Emv2.jpg/v1/fit/w_2500,h_1330,al_c/fbdb5b_176e691fc17e4ac7a511233562026f5a%7Emv2.jpg',
  'Atherton Library':
    'https://smcl.org/wp-content/uploads/sites/22/2016/05/logo-shared-to-social-media.png',
  'Menlo Park Library':
    'https://www.menlopark.gov/files/sharedassets/public/v/1/library-and-community-services/images/lcs-team-2023.jpg?w=1200',
  'Belle Haven Library':
    'https://www.menlopark.gov/files/sharedassets/public/v/1/library-and-community-services/images/lcs-team-2023.jpg?w=1200',
  'Lindsay Wildlife Experience':
    'https://upload.wikimedia.org/wikipedia/commons/b/bb/Bubo%2C_Lindsay%27s_Great_Horned_Owl_.jpg',
  "Children’s Fairyland":
    'https://fairyland.org/wp-content/uploads/children_on_carousel-1.png',
  "Children's Fairyland":
    'https://fairyland.org/wp-content/uploads/children_on_carousel-1.png',
  'Peninsula Jewish Community Center':
    'https://pjcc.org/wp-content/uploads/2025/06/Kids-Playing-In-Bounce-House-1.jpg',
  'Chabot Space & Science Center':
    'https://chabotspace.org/wp-content/uploads/2026/08/chabot-entrance.jpg',
  'Allied Arts Guild':
    'https://alliedartsguild.org/wp-content/uploads/2019/04/DSC_3009.jpg',
  'Magical Bridge Playground at Mitchell Park':
    'https://static.wixstatic.com/media/b287ea_fb25b3107a8c4c3f9a35d06ba6d8f456%7Emv2.jpg/v1/fit/w_2500,h_1330,al_c/b287ea_fb25b3107a8c4c3f9a35d06ba6d8f456%7Emv2.jpg',
  'Talo Yoga Palo Alto':
    'https://cdn.prod.website-files.com/67b5dc492203c300153847d3/67d070746ed12e09de630d48_0976_07%203.jpg',
  'Mitchell Park Library':
    'https://paloalto.bibliocommons.com/events/uploads/images/full/fdfb8e795a6c63d5c07f9549e3131b62/storytime-event.png',
  'College Terrace Library':
    'https://paloalto.bibliocommons.com/events/uploads/images/full/9b7a25ea67902bd2fd8d042fab8b9d0b/18.png',
  // Mountain View City Hall Plaza / Lucie Stern: no civic/wrong-venue host defaults.
  // Markets and Lucie Stern programs fall through to clay unless they have their own imageUrl.
  // Sunnyvale Public Library / PACT: no shared host photo — use event flyer or clay.
}

/** Case-insensitive venue / host alias → canonical EVENT_HOST_IMAGES key */
const EVENT_HOST_IMAGE_ALIASES: Record<string, string> = {
  'linden tree books': 'Linden Tree Books',
  'cantor arts center': 'Cantor Arts Center',
  'cantor arts center at stanford university': 'Cantor Arts Center',
  'iris & b. gerald cantor center for visual arts': 'Cantor Arts Center',
  'los altos library': 'Los Altos Library',
  'mountain view public library': 'Mountain View Public Library',
  'mountain view library': 'Mountain View Public Library',
  'magical bridge playground · fair oaks park': 'Magical Bridge Playground · Fair Oaks Park',
  'magical bridge playground': 'Magical Bridge Playground',
  'magical bridge': 'Magical Bridge Playground',
  'unity church · music together palo alto': 'Unity Church · Music Together Palo Alto',
  'music together palo alto': 'Music Together Palo Alto',
  'unity church': 'Unity Church · Music Together Palo Alto',
  'downtown mountain view': 'Downtown Mountain View',
  'downtown castro street': 'Downtown Castro Street',
  'downtown los altos': 'Downtown Los Altos',
  'civic center plaza': 'Civic Center Plaza',
  'deer hollow farm': 'Deer Hollow Farm',
  'heritage park': 'Heritage Park',
  'rengstorff park': 'Rengstorff Park',
  'elizabeth f. gamble garden': 'Elizabeth F. Gamble Garden',
  'gamble garden': 'Gamble Garden',
  'pioneer park': 'Pioneer Park',
  'mountain view center for the performing arts': 'Mountain View Center for the Performing Arts',
  'mvcpa': 'Mountain View Center for the Performing Arts',
  'lemos farm': 'Lemos Farm',
  'garin regional park': 'Garin Regional Park',
  'garin': 'Garin Regional Park',
  'ravenswood historic site': 'Ravenswood Historic Site',
  'ravenswood': 'Ravenswood Historic Site',
  'meek estate park': 'Meek Estate Park',
  'meek park': 'Meek Estate Park',
  'hidden villa': 'Hidden Villa',
  filoli: 'Filoli',
  'cityline sunnyvale': 'Cityline Sunnyvale',
  cityline: 'Cityline Sunnyvale',
  'lytton plaza': 'Lytton Plaza',
  'plaza de césar chávez': 'Plaza de César Chávez',
  'plaza de cesar chavez': 'Plaza de César Chávez',
  'vasona lake county park': 'Vasona Lake County Park',
  vasona: 'Vasona Lake County Park',
  'billy jones wildcat railroad · oak meadow park': 'Billy Jones Wildcat Railroad · Oak Meadow Park',
  'billy jones wildcat railroad': 'Billy Jones Wildcat Railroad',
  'billy jones': 'Billy Jones Wildcat Railroad',
  'caltrain · peninsula stations': 'Caltrain · Peninsula stations',
  caltrain: 'Caltrain',
  'oshman family jcc · jeff center': 'Oshman Family JCC · Jeff Center',
  'oshman family jcc': 'Oshman Family JCC',
  ofjcc: 'Oshman Family JCC',
  'jeff center for families': 'Jeff Center for Families',
  'jeff center': 'Jeff Center for Families',
  ecocenter: 'EcoCenter',
  'eco center': 'EcoCenter',
  'little bookworm chinese library': 'Little Bookworm Chinese Library',
  'little bookworm': 'Little Bookworm Chinese Library',
  'atherton library': 'Atherton Library',
  'menlo park library': 'Menlo Park Library',
  'belle haven library': 'Belle Haven Library',
  'lindsay wildlife experience': 'Lindsay Wildlife Experience',
  'lindsay wildlife': 'Lindsay Wildlife Experience',
  "children’s fairyland": "Children’s Fairyland",
  "children's fairyland": "Children's Fairyland",
  fairyland: "Children's Fairyland",
  'peninsula jewish community center': 'Peninsula Jewish Community Center',
  pjcc: 'Peninsula Jewish Community Center',
  'chabot space & science center': 'Chabot Space & Science Center',
  chabot: 'Chabot Space & Science Center',
  'allied arts guild': 'Allied Arts Guild',
  'magical bridge playground at mitchell park': 'Magical Bridge Playground at Mitchell Park',
  'talo yoga palo alto': 'Talo Yoga Palo Alto',
  'talo yoga': 'Talo Yoga Palo Alto',
  'mitchell park library': 'Mitchell Park Library',
  'college terrace library': 'College Terrace Library',
  'mountain view city hall plaza': 'Mountain View City Hall Plaza',
  'lucie stern community center': 'Lucie Stern Community Center',
  'lucie stern': 'Lucie Stern Community Center',
}

/** @deprecated Use getEventHostImageUrl */
export function getVenueImageUrl(venue: string | undefined | null): string | null {
  return getEventHostImageUrl(venue)
}

export function getEventHostImageUrl(hostOrVenue: string | undefined | null): string | null {
  const trimmed = String(hostOrVenue ?? '').trim()
  if (!trimmed) return null
  if (EVENT_HOST_IMAGES[trimmed]) return EVENT_HOST_IMAGES[trimmed]
  const canonical = EVENT_HOST_IMAGE_ALIASES[trimmed.toLowerCase()]
  return canonical ? EVENT_HOST_IMAGES[canonical] ?? null : null
}
