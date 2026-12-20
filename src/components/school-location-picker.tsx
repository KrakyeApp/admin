'use client';

import 'leaflet/dist/leaflet.css';
import type { Circle, LeafletMouseEvent, Map as LeafletMap, Marker } from 'leaflet';
import { Crosshair, Loader2, MapPin, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** The middle of Ghana, for a school that hasn't placed its pin yet. */
const GHANA_CENTER: [number, number] = [7.95, -1.03];
const GHANA_ZOOM = 7;
const SCHOOL_ZOOM = 17;

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/**
 * Where the school is, for teacher check-in: click the map or drag the pin onto the school,
 * use this device's location, or search for the school or a nearby place. The circle shows the
 * check-in radius. Map data © OpenStreetMap contributors.
 */
export function SchoolLocationPicker({
  latitude,
  longitude,
  radiusMeters,
  onChange,
  onClear,
}: {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  onChange: (latitude: number, longitude: number) => void;
  onClear: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const circleRef = useRef<Circle | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const onChangeRef = useRef(onChange);
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateNote, setLocateNote] = useState('');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const hasPin = latitude !== null && longitude !== null;

  // Leaflet touches `window`, so it loads in the browser only.
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    void import('leaflet').then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(containerRef.current, { scrollWheelZoom: false }).setView(
        hasPin ? [latitude, longitude] : GHANA_CENTER,
        hasPin ? SCHOOL_ZOOM : GHANA_ZOOM,
      );
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      map.on('click', (event: LeafletMouseEvent) => {
        onChangeRef.current(round(event.latlng.lat), round(event.latlng.lng));
      });
      mapRef.current = map;
      // A map drawn while hidden (another settings tab) has no size; measure again when shown.
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(containerRef.current);
      setReady(true);
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // The map is made once; the pin follows the props below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the pin and the radius circle where the settings say.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;
    if (latitude === null || longitude === null) {
      markerRef.current?.remove();
      circleRef.current?.remove();
      markerRef.current = null;
      circleRef.current = null;
      return;
    }
    const position: [number, number] = [latitude, longitude];
    if (!markerRef.current) {
      const icon = L.divIcon({
        className: 'krakye-school-pin',
        html: '<span></span>',
        iconSize: [28, 28],
        // The rotated square's point sits about 34px down.
        iconAnchor: [14, 34],
      });
      markerRef.current = L.marker(position, { icon, draggable: true, autoPan: true })
        .addTo(map)
        .on('dragend', () => {
          const point = markerRef.current?.getLatLng();
          if (point) onChangeRef.current(round(point.lat), round(point.lng));
        });
      // The saved location can arrive after the map opened on all of Ghana: go to it.
      if (map.getZoom() < 12) map.setView(position, SCHOOL_ZOOM);
    } else {
      markerRef.current.setLatLng(position);
    }
    const radius = Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : 100;
    if (!circleRef.current) {
      circleRef.current = L.circle(position, {
        radius,
        color: '#7c3aed',
        weight: 2,
        fillColor: '#7c3aed',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(position).setRadius(radius);
    }
  }, [ready, latitude, longitude, radiusMeters]);

  function flyTo(lat: number, lng: number) {
    mapRef.current?.flyTo([lat, lng], SCHOOL_ZOOM, { duration: 0.8 });
  }

  function useMyLocation() {
    if (!('geolocation' in navigator)) {
      setLocateNote('This browser cannot share its location. Search or click the map instead.');
      return;
    }
    setLocating(true);
    setLocateNote('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = round(position.coords.latitude);
        const lng = round(position.coords.longitude);
        onChangeRef.current(lat, lng);
        flyTo(lat, lng);
        const accuracy = Math.round(position.coords.accuracy);
        setLocateNote(
          accuracy > 100
            ? `Placed within about ${accuracy} m. This is rough, so drag the pin onto the school if it is off.`
            : 'Placed at this device’s location. Drag the pin if it is not quite on the school.',
        );
        setLocating(false);
      },
      (error) => {
        setLocateNote(
          error.code === error.PERMISSION_DENIED
            ? 'Location access was blocked. Allow it in the browser, or search or click the map instead.'
            : 'Could not find this device’s location. Search or click the map instead.',
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  async function search() {
    const text = query.trim();
    if (!text) return;
    setSearching(true);
    setSearchError('');
    setResults(null);
    try {
      const params = new URLSearchParams({ format: 'jsonv2', limit: '5', countrycodes: 'gh', q: text });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('Search failed');
      const found = (await response.json()) as SearchResult[];
      setResults(found);
    } catch {
      setSearchError('Search is not available right now. Click the map or use your location instead.');
    } finally {
      setSearching(false);
    }
  }

  function pick(result: SearchResult) {
    const lat = round(Number(result.lat));
    const lng = round(Number(result.lon));
    onChangeRef.current(lat, lng);
    flyTo(lat, lng);
    setResults(null);
    setLocateNote('Pin placed. Drag it onto the school building if it is not quite there.');
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        {/* Not a <form>: this sits inside the settings form, and forms can't nest. */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--krakye-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Enter searches the map instead of saving the settings form.
              if (event.key === 'Enter') {
                event.preventDefault();
                void search();
              }
            }}
            placeholder="Search for your school or a nearby place"
            aria-label="Search for the school on the map"
            className="w-full rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 py-2.5 pl-9 pr-20 text-sm focus:border-[var(--krakye-purple)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
          />
          <button
            type="button"
            onClick={() => void search()}
            disabled={searching || !query.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-[var(--krakye-purple)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
          {results ? (
            <div className="absolute left-0 right-0 top-full z-[1000] mt-1 overflow-hidden rounded-xl border border-[var(--krakye-border)] bg-white shadow-lg">
              {results.length === 0 ? (
                <p className="px-3.5 py-3 text-xs text-[var(--krakye-muted)]">
                  Nothing found. Try a nearby landmark or town, then drag the pin to the school.
                </p>
              ) : (
                results.map((result) => (
                  <button
                    key={result.place_id}
                    type="button"
                    onClick={() => pick(result)}
                    className="flex w-full items-start gap-2 px-3.5 py-2.5 text-left text-xs text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)]"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--krakye-purple)]" />
                    <span>{result.display_name}</span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--krakye-border)] bg-white px-3.5 py-2.5 text-xs font-semibold text-[var(--krakye-purple)] transition hover:bg-[var(--krakye-tint)] disabled:opacity-60"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
          {locating ? 'Finding You…' : 'Use My Current Location'}
        </button>
      </div>

      {searchError ? <p className="text-xs text-red-600">{searchError}</p> : null}

      <div className="relative overflow-hidden rounded-2xl border border-[var(--krakye-border)]">
        <div ref={containerRef} className="h-72 w-full sm:h-80" aria-label="Map of the school location" />
        {!hasPin && ready ? (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center">
            <span className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-[var(--krakye-text)] shadow">
              Click the map where the school is
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--krakye-muted)]">
          {locateNote ||
            (hasPin
              ? 'Drag the pin to adjust. Teachers must be inside the circle to check in.'
              : 'No location set, so teachers can check in from anywhere.')}
        </p>
        {hasPin ? (
          <button
            type="button"
            onClick={() => {
              onClear();
              setLocateNote('');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Location
          </button>
        ) : null}
      </div>

      <style>{`
        .krakye-school-pin span {
          display: block;
          width: 28px;
          height: 28px;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          background: #7c3aed;
          border: 3px solid #fff;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
        }
      `}</style>
    </div>
  );
}
