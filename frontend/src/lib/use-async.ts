// src/lib/use-async.ts — pola loading → ready | error dengan AbortController.
import { useEffect, useState } from "preact/hooks";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; error: Error };

/**
 * Menjalankan `run` setiap `deps` berubah.
 *
 * - Request lama dibatalkan saat deps berubah / komponen dilepas.
 * - Hasil yang sudah basi diabaikan, jadi tidak ada race condition.
 */
export function useAsync<T>(
  run: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });

    run(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: "ready", data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          error: error instanceof Error ? error : new Error(String(error)),
        });
      },
    );

    return () => controller.abort();
    // `run` sengaja tidak masuk deps: nilainya baru tiap render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
