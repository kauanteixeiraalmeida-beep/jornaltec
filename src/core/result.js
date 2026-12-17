export const ok = (data) => ({ ok: true, data, error: null });
export const fail = (error) => ({ ok: false, data: null, error });

export async function capture(operation) {
  try {
    return ok(await operation());
  } catch (error) {
    return fail(error);
  }
}
