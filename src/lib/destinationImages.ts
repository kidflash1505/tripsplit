export interface DestinationPhotoPreset {
  id: string;
  label: string;
  region: string;
  subtitle: string;
  imageUrl: string;
  defaultCurrency: string;
  emoji: string;
  keywords: readonly string[];
  alt: string;
}

export const DEFAULT_DESTINATION_IMAGE_URL = '/images/destinations/default-travel.jpg';

export const DESTINATION_PHOTO_PRESETS: readonly DestinationPhotoPreset[] = [
  {
    id: 'goa',
    label: 'Goa',
    region: 'India',
    subtitle: 'Sunlit beaches, coastal shacks & Konkan retreats',
    imageUrl: '/images/destinations/goa.jpg',
    defaultCurrency: 'INR',
    emoji: '🏖️',
    keywords: ['goa', 'panaji', 'panjim', 'baga', 'anjuna', 'calangute', 'palolem', 'vagator', 'konkan'],
    alt: 'Palm-fringed coastline in Goa at golden hour',
  },
  {
    id: 'manali',
    label: 'Manali',
    region: 'Himachal Pradesh, India',
    subtitle: 'Snow-dusted Himalayan valleys & alpine rivers',
    imageUrl: '/images/destinations/manali.jpg',
    defaultCurrency: 'INR',
    emoji: '🏔️',
    keywords: ['manali', 'himachal', 'shimla', 'kasol', 'spiti', 'leh', 'ladakh', 'dharamshala', 'rishikesh', 'rohtang', 'kullu'],
    alt: 'Snow-capped Himalayan peaks and river valley in Manali',
  },
  {
    id: 'jaipur',
    label: 'Jaipur',
    region: 'Rajasthan, India',
    subtitle: 'Terracotta palaces, hill forts & desert heritage',
    imageUrl: '/images/destinations/jaipur.jpg',
    defaultCurrency: 'INR',
    emoji: '🏰',
    keywords: ['jaipur', 'rajasthan', 'jodhpur', 'jaisalmer', 'pushkar', 'amer', 'pink city'],
    alt: 'Ornate terracotta sandstone palace facade in Jaipur',
  },
  {
    id: 'kerala',
    label: 'Kerala',
    region: 'South India',
    subtitle: 'Emerald backwaters, houseboats & lush Munnar hills',
    imageUrl: '/images/destinations/kerala.jpg',
    defaultCurrency: 'INR',
    emoji: '⛵',
    keywords: ['kerala', 'alleppey', 'alappuzha', 'munnar', 'kochi', 'cochin', 'wayanad', 'kovalam', 'varkala', 'backwater'],
    alt: 'Traditional houseboat gliding along the Kerala backwaters',
  },
  {
    id: 'udaipur',
    label: 'Udaipur',
    region: 'Rajasthan, India',
    subtitle: 'Lakefront marble palaces & twilight boat rides',
    imageUrl: '/images/destinations/udaipur.jpg',
    defaultCurrency: 'INR',
    emoji: '🌅',
    keywords: ['udaipur', 'pichola', 'mewar', 'fateh sagar'],
    alt: 'Lakefront heritage palaces glowing at sunset in Udaipur',
  },
  {
    id: 'varanasi',
    label: 'Varanasi',
    region: 'Uttar Pradesh, India',
    subtitle: 'Golden riverfront ghats & timeless sandstone heritage',
    imageUrl: '/images/destinations/varanasi.jpg',
    defaultCurrency: 'INR',
    emoji: '🪔',
    keywords: ['varanasi', 'banaras', 'benares', 'kashi', 'ganga', 'ganges', 'ghat', 'haridwar'],
    alt: 'Sunrise over historic sandstone riverfront ghats in Varanasi',
  },
  {
    id: 'kashmir',
    label: 'Kashmir',
    region: 'North India',
    subtitle: 'Mirror lakes, shikaras & snow-veiled Zabarwan peaks',
    imageUrl: '/images/destinations/kashmir.jpg',
    defaultCurrency: 'INR',
    emoji: '🏔️',
    keywords: ['kashmir', 'srinagar', 'gulmarg', 'pahalgam', 'dal lake', 'sonamarg'],
    alt: 'Wooden shikara boats on Dal Lake with misty mountains in Kashmir',
  },
  {
    id: 'mountains',
    label: 'Alpine & Rail',
    region: 'Global Escapes',
    subtitle: 'Mountain passes, scenic rail lines & highland trails',
    imageUrl: '/images/destinations/mountains.jpg',
    defaultCurrency: 'EUR',
    emoji: '🚆',
    keywords: ['alps', 'swiss', 'switzerland', 'mountain', 'trek', 'hill', 'rail', 'train', 'dolomite', 'banff', 'patagonia', 'nepal', 'himalaya'],
    alt: 'Scenic alpine mountain pass and stone railway viaduct',
  },
  {
    id: 'beach',
    label: 'Islands & Coast',
    region: 'Global Escapes',
    subtitle: 'Turquoise bays, cliffside towns & island hopping',
    imageUrl: '/images/destinations/beach.jpg',
    defaultCurrency: 'USD',
    emoji: '🌊',
    keywords: ['beach', 'island', 'bali', 'maldives', 'amalfi', 'santorini', 'coast', 'sea', 'ocean', 'phuket', 'andaman', 'lakshadweep', 'pondicherry', 'puducherry'],
    alt: 'Sunlit turquoise coastal bay surrounded by limestone cliffs',
  },
  {
    id: 'city',
    label: 'Historic Cities',
    region: 'Global Escapes',
    subtitle: 'Golden rooftops, promenades & culinary districts',
    imageUrl: '/images/destinations/city.jpg',
    defaultCurrency: 'EUR',
    emoji: '✈️',
    keywords: ['paris', 'tokyo', 'london', 'rome', 'kyoto', 'barcelona', 'istanbul', 'singapore', 'dubai', 'mumbai', 'delhi', 'bengaluru', 'bangalore', 'chennai', 'kolkata', 'city', 'europe'],
    alt: 'Historic city skyline and warm cobblestone promenade at golden hour',
  },
] as const;

export const FEATURED_INDIAN_DESTINATIONS: readonly DestinationPhotoPreset[] =
  DESTINATION_PHOTO_PRESETS.slice(0, 7);

export function isSafeCoverImageUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith('/images/destinations/')) {
    return /^\/images\/destinations\/[a-z0-9._-]+$/i.test(trimmed) ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function matchDestinationPhotoPreset(
  ...inputs: Array<string | null | undefined>
): DestinationPhotoPreset | null {
  const haystack = inputs
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(' ')
    .toLowerCase();

  if (!haystack) {
    return null;
  }

  for (const preset of DESTINATION_PHOTO_PRESETS) {
    for (const keyword of preset.keywords) {
      if (haystack.includes(keyword)) {
        return preset;
      }
    }
  }

  return null;
}

export function resolveDestinationImage(options: {
  coverImageUrl?: string | null;
  destination?: string | null;
  title?: string | null;
  location?: string | null;
}): {
  primaryUrl: string;
  fallbackUrl: string;
  defaultUrl: string;
  alt: string;
  matchedPresetId: string | null;
} {
  const safeCustomUrl = isSafeCoverImageUrl(options.coverImageUrl);
  const matchedPreset = matchDestinationPhotoPreset(
    options.destination,
    options.location,
    options.title,
  );

  const destinationLabel =
    options.destination?.trim() || options.location?.trim() || options.title?.trim();

  const alt = matchedPreset
    ? destinationLabel
      ? `${destinationLabel} — ${matchedPreset.alt}`
      : matchedPreset.alt
    : destinationLabel
    ? `Scenic travel landscape for ${destinationLabel}`
    : 'Scenic travel route horizon at golden hour';

  if (safeCustomUrl) {
    return {
      primaryUrl: safeCustomUrl,
      fallbackUrl: matchedPreset?.imageUrl ?? DEFAULT_DESTINATION_IMAGE_URL,
      defaultUrl: DEFAULT_DESTINATION_IMAGE_URL,
      alt,
      matchedPresetId: matchedPreset?.id ?? null,
    };
  }

  return {
    primaryUrl: matchedPreset?.imageUrl ?? DEFAULT_DESTINATION_IMAGE_URL,
    fallbackUrl: DEFAULT_DESTINATION_IMAGE_URL,
    defaultUrl: DEFAULT_DESTINATION_IMAGE_URL,
    alt,
    matchedPresetId: matchedPreset?.id ?? null,
  };
}
