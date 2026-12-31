export async function packed<T>(file: string): Promise<T> {
  const r = await fetch("/" + file + ".txt");
  if (!r.ok) throw Error("Archive unavailable");
  const a = Uint8Array.from(atob(await r.text()), (c) => c.charCodeAt(0));
  return new Response(
    new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
