/**
 * True when Drift's server can do more than the built-in trips. Real prices from
 * Kiwi.com and trivago need no key, so being signed in is enough.
 */
export const canSearchLive = (isSignedIn: boolean): boolean => isSignedIn;
