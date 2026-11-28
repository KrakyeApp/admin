'use client';

import { geoMercator, geoPath } from 'd3-geo';
import { useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-50m.json';

interface CityPin {
  name: string;
  students: number;
  coords: [number, number]; // [longitude, latitude]
}

const GHANA_CITIES: CityPin[] = [
  { name: 'Accra', students: 540, coords: [-0.187, 5.6037] },
  { name: 'Kumasi', students: 310, coords: [-1.6244, 6.6885] },
  { name: 'Tamale', students: 145, coords: [-0.8393, 9.4034] },
  { name: 'Takoradi', students: 130, coords: [-1.7603, 4.8986] },
  { name: 'Cape Coast', students: 115, coords: [-1.2466, 5.1053] },
];

const topology = countriesAtlas as unknown as Topology;
const countries = feature(
  topology,
  topology.objects.countries as Parameters<typeof feature>[1],
);
const ghanaFeature =
  countries.type === 'FeatureCollection'
    ? countries.features.find(
        (f) => f.id === '288' || f.properties?.name === 'Ghana',
      )
    : undefined;

const width = 240;
const height = 270;
const projection = ghanaFeature
  ? geoMercator().fitExtent(
      [
        [14, 12],
        [width - 14, height - 12],
      ],
      ghanaFeature,
    )
  : null;
const generator = projection ? geoPath(projection) : null;
const pathD = ghanaFeature && generator ? generator(ghanaFeature) || '' : '';
const projectedPins = ghanaFeature && projection
  ? GHANA_CITIES.map((city) => {
      const point = projection(city.coords);
      return {
        ...city,
        x: point ? point[0] : 0,
        y: point ? point[1] : 0,
      };
    })
  : [];

export function GhanaMap() {
  const [activeCity, setActiveCity] = useState<CityPin>(GHANA_CITIES[0]);

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full flex items-center justify-center">
        <svg viewBox="0 0 240 270" className="w-full max-w-[220px] h-auto overflow-visible">
          {pathD && (
            <path
              d={pathD}
              fill="#F3EEFE"
              stroke="#C4B5FD"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          )}

          {projectedPins.map((pin) => {
            const isSelected = activeCity.name === pin.name;
            return (
              <g
                key={pin.name}
                transform={`translate(${pin.x}, ${pin.y})`}
                onMouseEnter={() => setActiveCity(pin)}
                onClick={() => setActiveCity(pin)}
                className="cursor-pointer"
              >
                {isSelected && (
                  <circle r="11" fill="#7C3AED" fillOpacity="0.18" />
                )}
                <circle
                  r={isSelected ? 5.5 : 4}
                  fill={isSelected ? '#7C3AED' : '#F5A623'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 w-full rounded-2xl bg-[var(--krakye-bg)]/80 px-3.5 py-2.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--krakye-purple)]" />
          <span className="font-semibold text-[var(--krakye-text)]">{activeCity.name}</span>
        </div>
        <span className="text-[var(--krakye-muted)]">
          <strong className="text-[var(--krakye-text)]">{activeCity.students}</strong> students
        </span>
      </div>
    </div>
  );
}
