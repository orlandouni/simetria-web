/**
 * Las fotos del portafolio subidas antes del 21-jun-2026 se guardaron como
 * links temporales de S3 (https://bucket.s3...amazonaws.com/portafolio/x.jpg?X-Amz-...),
 * que caducan. Esto recupera la ruta ("portafolio/x.jpg") para pedir un link
 * nuevo cada vez. Si ya es una ruta, la regresa igual.
 */
export function storagePath(value: string): string {
  if (!/^https?:\/\//i.test(value)) return value;
  try {
    const url = new URL(value);
    // Formato virtual-host (bucket.s3.region.amazonaws.com/key) o path-style (s3.region.amazonaws.com/bucket/key)
    let key = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    const idx = key.indexOf("portafolio/");
    if (idx > 0) key = key.slice(idx);
    return key || value;
  } catch {
    return value;
  }
}
