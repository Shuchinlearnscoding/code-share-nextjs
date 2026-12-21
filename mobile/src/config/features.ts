/**
 * Product lines that get their own tab. Member referral codes (邀請碼) and the
 * member area (會員) are always on.
 *
 * Owner decision: 折扣碼 and 信用卡優惠 are on now with empty placeholder
 * screens, before their data exists (backend and website work: DAI-163,
 * DAI-165, DAI-166, DAI-202 for discount codes; DAI-206 for card offers).
 * Empty tabs are an App Store Review risk (guideline 2.1, incomplete app):
 * fill them, or switch these off, before a public release.
 *
 * Merchant discount codes (折扣碼) are a separate product line from member
 * referral codes: their own tab, stack, screens and copy.
 */
export type Features = {
  /** 折扣碼: merchant discount codes. */
  discountCodes: boolean;
  /** 信用卡優惠: credit card offers. */
  cardOffers: boolean;
};

export const FEATURES: Features = {
  discountCodes: true,
  cardOffers: true,
};
