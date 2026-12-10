/** GET test hooks are enabled only when SELFTEST_KEY is set on the server and the caller supplies it. */
export function testAllowed(req: Request): boolean {
  const key = process.env.SELFTEST_KEY;
  return !!key && new URL(req.url).searchParams.get("key") === key;
}
