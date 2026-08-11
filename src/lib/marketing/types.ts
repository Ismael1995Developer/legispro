import type { MarketingChannel } from "./channels";

export interface MarketingInvestmentDTO {
  id: number;
  channel: MarketingChannel;
  campaign: string | null;
  platform: string | null;
  startDate: string;
  endDate: string;
  amount: number;
  notes: string | null;
  externalCampaignId: string | null;
  externalAccountId: string | null;
  createdById: number | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingInvestmentFilters {
  from?: Date;
  to?: Date;
  channel?: MarketingChannel;
}
