const short = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const full = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'medium' });

export const formatDate = (iso: string) => short.format(new Date(iso));
export const formatDateLong = (iso: string) => full.format(new Date(iso));
