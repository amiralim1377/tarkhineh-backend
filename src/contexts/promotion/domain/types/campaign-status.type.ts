export const CAMPAIGN_STATUS = {
  DRAFT: 'DRAFT',
  ENABLED: 'ENABLED',
  PAUSED: 'PAUSED',
  ARCHIVED: 'ARCHIVED',
} as const;

export type CampaignStatus =
  (typeof CAMPAIGN_STATUS)[keyof typeof CAMPAIGN_STATUS];
