export const REQUEST_DEADLINE_MS = 15_000;

export class RequestDeadlineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestDeadlineError";
  }
}

interface RequestDeadlineOptions {
  timeoutMs?: number;
  message?: string;
  signal?: AbortSignal;
}

/** Bounds UI waiting without claiming that the underlying provider request was cancelled. */
export function withRequestDeadline<T>(
  request: PromiseLike<T>,
  options: RequestDeadlineOptions = {},
): Promise<T> {
  const { timeoutMs = REQUEST_DEADLINE_MS, message = "The request took too long. Check your connection and try again.", signal } = options;
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", handleAbort);
    };
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const handleAbort = () => finish(() => reject(signal?.reason ?? new DOMException("The request was cancelled.", "AbortError")));
    const timeout = setTimeout(() => finish(() => reject(new RequestDeadlineError(message))), timeoutMs);
    if (signal?.aborted) handleAbort();
    else signal?.addEventListener("abort", handleAbort, { once: true });
    Promise.resolve(request).then(
      (value) => finish(() => resolve(value)),
      (error: unknown) => finish(() => reject(error)),
    );
  });
}
