// What each QR code contains: the web address of the asset's page.
//
// THE ONE SETTING: before printing the final labels, put the group's hosted
// address between the quotes, e.g. 'https://desktrace.example.com'.
// Left blank, the codes use whatever address this page was opened at.
export const SITE_URL = ''

export const siteUrl = () => (SITE_URL || window.location.origin).replace(/\/+$/, '')

export const assetLink = (tag) => `${siteUrl()}/assets/${encodeURIComponent(tag)}`

// True when the codes would only open on this computer.
export const isLocalOnly = () => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(siteUrl()).hostname)
