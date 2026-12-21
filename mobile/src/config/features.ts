/**
 * Product lines that get their own tab. Each one stays off until it has real
 * data, so the app never shows an empty "coming soon" tab (also an App Review
 * risk). Member referral codes (邀請碼) and the member area (會員) are always on.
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
  discountCodes: false,
  cardOffers: false,
};
