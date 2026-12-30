/** Today as YYYY-MM-DD in the local time zone. Call it in the browser: a server may run in another zone. */
export function todayLocal(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
