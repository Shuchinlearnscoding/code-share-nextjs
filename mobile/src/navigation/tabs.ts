import type { Features } from '@/config/features';
import type { TabParamList } from './types';

export type TabKey = keyof TabParamList;

/** The tabs to show, in order. Flagged product lines appear only when switched on. */
export function tabsFor(features: Features): TabKey[] {
  return [
    'ReferralsTab',
    ...(features.discountCodes ? (['DiscountsTab'] as const) : []),
    ...(features.cardOffers ? (['CardsTab'] as const) : []),
    'MemberTab',
  ];
}
