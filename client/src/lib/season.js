// The store runs on New York time, so its seasons do too.
export const shopMonth = () => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric' }).format(new Date()))
