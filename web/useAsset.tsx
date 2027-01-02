import { useEffect, useState } from "react";
export function useAsset<T>(file: string) {
  const [state, set] = useState<{ file: string; data?: T; error?: boolean }>({
    file,
  });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set({ file });
    fetch("/" + file)
      .then(async (r) => {
        if (!r.ok) throw Error();
        if (file.endsWith(".json")) return r.json();
        const b = Uint8Array.from(atob(await r.text()), (c) => c.charCodeAt(0));
        return new Response(
          new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip")),
        ).json();
      })
      .then((data) => {
        if (active) set({ file, data });
      })
      .catch(() => {
        if (active) set({ file, error: true });
      });
    return () => {
      active = false;
    };
  }, [file, attempt]);
  return {
    data: state.file === file ? state.data : undefined,
    loading: state.error ? (
      <button onClick={() => retry(attempt + 1)}>
        Archive unavailable · Retry
      </button>
    ) : (
      <p role="status">Loading archive…</p>
    ),
  };
}
