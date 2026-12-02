export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const dateOptions: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  };
  return date.toLocaleDateString("en-GB", dateOptions);
}

export function formatDateTime(dateString: string): string {
  const date = new Date(dateString);
  const dateOptions: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "numeric",
  };
  return date.toLocaleString("en-GB", dateOptions);
}

export function calculateDateDifference(timestamp: number): string | null {
  const inputDate = new Date(timestamp * 1000);
  const now = new Date();

  const timeDiff = inputDate.getTime() - now.getTime();
  const dayDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));

  if (dayDiff < 1) {
    return null;
  } else if (dayDiff < 2) {
    return `${dayDiff} day`;
  } else {
    return `${dayDiff} days`;
  }
}

export function formatUtcDate(timestamp: number): string {
  const date = new Date(timestamp * 1000);
  const dateOptions: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  };
  return date.toLocaleString("en-GB", dateOptions);
}
