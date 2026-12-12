const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** "Shared by Sang", or "Shared anonymously" when the sharer gave no name. */
export function sharedByLabel(sharedBy: string | null): string {
  return sharedBy ? `Shared by ${sharedBy}` : 'Shared anonymously'
}

/** An ISO 8601 timestamp as a short date: "5 Mar 2026". */
export function shortDate(timestamp: string): string {
  return dateFormat.format(new Date(timestamp))
}
