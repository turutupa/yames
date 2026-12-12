import type { AudioInputDevice } from "../../types";

/**
 * The input the header's chip names outside a Session (w3-polish2 item 2).
 *
 * "Input off" with a crossed mic read as a fault on Today, Paths and Progress,
 * where nothing is meant to be listening yet. The chip names what WILL be
 * heard instead: the saved device when it is plugged in, else the system's
 * default. Null when neither is listed, which is the one case the chip says
 * "Set up input".
 */
export function inputChipName(
  devices: readonly AudioInputDevice[],
  selectedDevice: string | undefined | null,
): string | null {
  if (selectedDevice && devices.some((d) => d.name === selectedDevice)) return selectedDevice;
  return devices.find((d) => d.isDefault)?.name ?? null;
}
