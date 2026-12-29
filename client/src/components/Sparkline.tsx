import React from 'react';

interface SparklineProps {
  values: number[];
  max?: number;
  strokeColor: string;
  fillColor: string;
  height?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  max = 100,
  strokeColor,
  fillColor,
  height = 52,
}) => {
  const width = 220;
  const safeValues = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
  const step = width / (safeValues.length - 1);

  const points = safeValues.map((v, i) => {
    const clamped = Math.max(0, Math.min(max, v));
    const x = i * step;
    const y = height - (clamped / max) * (height - 6) - 3;
    return { x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      aria-hidden="true"
    >
      <path d={areaPath} fill={fillColor} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {points.length > 0 && (
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r="3.2"
          fill={strokeColor}
        />
      )}
    </svg>
  );
};
