/** The server's Arabic error message from a failed response, or the status when it sent none. */
export async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  return body?.error?.message ?? `فشل الطلب (${response.status})`;
}
