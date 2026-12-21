import { Alert, Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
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
    await Clipboard.setStringAsync(inviteCode.code);
    return 'home.messages.codeCopied';
  }
  return 'home.messages.thanksUse';
}

export function openOnWebsite(path: string) {
  return WebBrowser.openBrowserAsync(siteUrl(path));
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
