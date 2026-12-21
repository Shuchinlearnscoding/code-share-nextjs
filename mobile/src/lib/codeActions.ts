import { Alert, Linking, Share } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { sendReferralEvent, type InviteCode } from './api';
import { siteUrl } from './config';
import { t } from './i18n';

/**
 * "Use" a code the way the website does: record the use (best effort, never
 * blocking), then open the referral link or copy the code. Returns the message
 * key to show.
 */
export async function applyInviteCode(inviteCode: InviteCode): Promise<string> {
  sendReferralEvent({ inviteCodeId: inviteCode.id }).catch(() => {});

  if (inviteCode.referralUrl) {
    await Linking.openURL(inviteCode.referralUrl);
    return 'home.messages.linkOpened';
  }
  if (inviteCode.code) {
    Clipboard.setString(inviteCode.code);
    return 'home.messages.codeCopied';
  }
  return 'home.messages.thanksUse';
}

/**
 * One tap on the code itself: copy whatever is shown (the code, or the
 * referral link) and record the use like the main button does.
 */
export function copyInviteValue(inviteCode: InviteCode): string | null {
  const value = inviteCode.code || inviteCode.referralUrl;
  if (!value) return null;
  sendReferralEvent({ inviteCodeId: inviteCode.id }).catch(() => {});
  Clipboard.setString(value);
  return inviteCode.code ? 'home.messages.codeCopied' : 'app.linkCopied';
}

/** The iOS share sheet with the code or link, so it can go to LINE, Messages, Notes… */
export function shareInviteCode(inviteCode: InviteCode) {
  const value = inviteCode.code || inviteCode.referralUrl;
  if (!value) return Promise.resolve();
  const label = inviteCode.code ? t('app.shareCodeLabel') : t('app.shareLinkLabel');
  return Share.share({ message: `${inviteCode.platformName} ${label}：${value}` }).then(() => undefined);
}

export function openOnWebsite(path: string) {
  return Linking.openURL(siteUrl(path));
}

/**
 * Reports are counted per signed-in account (POST /api/referrals/report needs
 * the website session), which the app does not have yet, so reporting is
 * handed to the website's merchant page.
 */
export function confirmReportOnWebsite(platformPath: string) {
  Alert.alert(t('home.report.loginTitle'), t('home.report.loginDesc'), [
    { text: t('home.report.cancel'), style: 'cancel' },
    { text: t('app.reportOnWebsite'), onPress: () => openOnWebsite(platformPath) },
  ]);
}
