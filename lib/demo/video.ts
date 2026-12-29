// The product video on /demo. To change it, paste the new Google Drive link here. The file must be shared as
// "Anyone with the link". Left empty, the page says that the video is not there yet.
// Another site also needs its address in `frame-src` in next.config.ts.
export const DEMO_VIDEO_URL: string = "https://drive.google.com/file/d/1Cz603ghOnMixcS5qrEdbS7H7l6LZT0mc/view?usp=sharing";

// Drive's own player for a shared file, or null for anything else.
export function playerOf(url: string): string | null {
  const id = url.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)(?:\/|$)/)?.[1];
  return id ? `https://drive.google.com/file/d/${id}/preview` : null;
}
