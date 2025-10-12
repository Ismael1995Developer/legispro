export const env = {
  GA_ID: process.env.NEXT_PUBLIC_GA_ID || 'G-PWJR0ZLDTP',
  FB_PIXEL_ID: process.env.NEXT_PUBLIC_FB_PIXEL_ID || '',
  GA_ADS_ID: process.env.NEXT_PUBLIC_GA_ADS_ID || '',
  SITE_URL:
    process.env.NEXT_PUBLIC_SITE_URL || 'https://karinepaulinoadvocacia.com.br',
  GOOGLE_SITE_VERIFICATION:
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
    'D31w153DDeZzBE_zq7u0hg4OntqSeKUHUGeKAkC5NVg',
} as const;
