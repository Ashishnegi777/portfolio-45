// Shared by the leaves and the portrait. A slow swell carries shorter gusts.
export function wind(t) {
  const wave = .5 + .5 * Math.sin(t * 1.37 + .55 * Math.sin(t * .65));
  return .12 + wave * wave * (.7 + .18 * Math.sin(t * 3.8));
}

export const previewWind = new URLSearchParams(location.search).get("motion") === "on";
