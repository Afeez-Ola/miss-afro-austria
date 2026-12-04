// Midnight immediately after the final application day in Europe/Vienna.
export const applicationDeadline = '2027-03-01T00:00:00+01:00';

export const applicationsAreOpen = (now = Date.now()) => now < Date.parse(applicationDeadline);
