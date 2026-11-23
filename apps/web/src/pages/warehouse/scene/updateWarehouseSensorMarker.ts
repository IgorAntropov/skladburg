import type { WarehouseSensorLayoutValue } from './warehouseSensorLayout';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export const updateWarehouseSensorMarker = (element: HTMLElement, marker: WarehouseSensorLayoutValue['markers'][number]): void => {
  const state = marker.hasActiveAlert ? 'active' : 'normal';
  if (element.dataset.state === state) {
    return;
  }
  element.className = 'pointer-events-none absolute left-0 top-0 size-9 -translate-x-1/2 -translate-y-full';
  element.dataset.testid = `warehouse-scene-sensor-${marker.zoneId}`;
  element.dataset.state = state;
  element.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const ink = marker.hasActiveAlert ? 'var(--color-on-status-alarm)' : 'var(--world-banner-text)';
  svg.setAttribute('stroke', ink);
  const plate = document.createElementNS(SVG_NAMESPACE, 'path');
  plate.setAttribute('fill', marker.hasActiveAlert ? 'var(--color-status-alarm)' : 'var(--world-water)');
  plate.setAttribute('d', marker.hasActiveAlert ? 'M16 2 30 28H2Z' : 'M16 2a14 14 0 1 0 0 28 14 14 0 1 0 0-28');
  const stem = document.createElementNS(SVG_NAMESPACE, 'path');
  stem.setAttribute('d', marker.hasActiveAlert ? 'M16 11v7' : 'M16 8v13');
  const dot = document.createElementNS(SVG_NAMESPACE, 'circle');
  dot.setAttribute('cx', '16');
  dot.setAttribute('cy', marker.hasActiveAlert ? '22' : '21');
  dot.setAttribute('r', marker.hasActiveAlert ? '1.5' : '3');
  dot.setAttribute('fill', ink);
  dot.setAttribute('stroke', 'none');
  svg.append(plate, stem, dot);
  element.replaceChildren(svg);
};
