import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  AlertTriangle,
  Box,
  Compass,
  Crosshair,
  Droplets,
  Gauge,
  Layers,
  Maximize2,
  Minimize2,
  Radio,
  RotateCcw,
  Sun,
  Waves,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn, formatNum, statusColor } from '@/lib/utils'
import type {
  DashboardOverview,
  PipelineInfo,
  PipelineLeakAnalysis,
  PumpStationInfo,
  ReservoirInfo,
  RoundaboutInfo,
  Sensor,
  SolarStation,
  ZoneSummary,
} from '@/types'

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs')

interface WaterNetworkMapProps {
  overview: DashboardOverview
  selectedZoneId: string | null
  selectedSensorId: string | null
  onSelectZone: (id: string | null) => void
  onSelectSensor: (id: string | null) => void
  heightClass?: string
  immersive?: boolean
}

type LayerKey =
  | 'zones'
  | 'pipelines'
  | 'reservoirs'
  | 'tanks'
  | 'sensors'
  | 'leaks'
  | 'roundabouts'
  | 'solar_monitoring_stations'
type StatusFilter = 'all' | 'normal' | 'warning' | 'critical'

function buildLocalBackdropGeoJson(): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (let lng = 78.95; lng <= 79.051; lng += 0.01) {
    features.push({
      type: 'Feature',
      properties: { kind: 'grid' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, 20.905],
          [lng, 20.99],
        ],
      },
    })
  }
  for (let lat = 20.91; lat <= 20.985; lat += 0.01) {
    features.push({
      type: 'Feature',
      properties: { kind: 'grid' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [78.945, lat],
          [79.055, lat],
        ],
      },
    })
  }
  return { type: 'FeatureCollection', features }
}

function interpolateLine(coords: [number, number][], t: number): [number, number] {
  if (coords.length === 0) return [79.0, 20.95]
  if (coords.length === 1) return coords[0]
  const segCount = coords.length - 1
  const scaled = (((t % 1) + 1) % 1) * segCount
  const idx = Math.min(Math.floor(scaled), segCount - 1)
  const localT = scaled - idx
  const [x1, y1] = coords[idx]
  const [x2, y2] = coords[idx + 1]
  return [x1 + (x2 - x1) * localT, y1 + (y2 - y1) * localT]
}

export function WaterNetworkMap({
  overview,
  selectedZoneId,
  selectedSensorId,
  onSelectZone,
  onSelectSensor,
  heightClass = 'h-[520px]',
  immersive = false,
}: WaterNetworkMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])
  const pipelinesRef = useRef<PipelineInfo[]>(overview.pipelines)
  pipelinesRef.current = overview.pipelines

  const [mapReady, setMapReady] = useState(false)
  const [is3D, setIs3D] = useState(true)
  const [layersOpen, setLayersOpen] = useState(true)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [visibleLayers, setVisibleLayers] = useState<Record<LayerKey, boolean>>({
    zones: true,
    pipelines: true,
    reservoirs: true,
    tanks: true,
    sensors: true,
    leaks: true,
    roundabouts: true,
    solar_monitoring_stations: true,
  })
  const [inspectedEntity, setInspectedEntity] = useState<
    | { kind: 'zone'; data: ZoneSummary }
    | { kind: 'sensor'; data: Sensor }
    | { kind: 'reservoir'; data: ReservoirInfo }
    | { kind: 'pump'; data: PumpStationInfo }
    | { kind: 'leak'; data: PipelineLeakAnalysis }
    | { kind: 'roundabout'; data: RoundaboutInfo }
    | { kind: 'solar'; data: SolarStation }
    | null
  >(null)

  const filteredZones = useMemo(() => {
    if (statusFilter === 'all') return overview.zones
    return overview.zones.filter((z) => z.status === statusFilter)
  }, [overview.zones, statusFilter])

  const filteredZoneIds = useMemo(
    () => new Set(filteredZones.map((z) => z.id)),
    [filteredZones],
  )

  const suspectedLeaks = useMemo(() => {
    return (overview.hydraulics?.segments ?? []).filter(
      (s) => s.suspected_leak && s.leak_latitude !== null && s.leak_longitude !== null,
    )
  }, [overview.hydraulics])

  useEffect(() => {
    if (selectedZoneId) {
      const z = overview.zones.find((item) => item.id === selectedZoneId)
      if (z) setInspectedEntity({ kind: 'zone', data: z })
    } else if (selectedSensorId) {
      const s = overview.sensors.find((item) => item.id === selectedSensorId)
      if (s) setInspectedEntity({ kind: 'sensor', data: s })
    }
  }, [overview.zones, overview.sensors, selectedZoneId, selectedSensorId])

  useEffect(() => {
    if (!containerRef.current) return

    const tileOrigin = window.location.origin
    const style: maplibregl.StyleSpecification = {
      version: 8,
      name: 'JalFlow CARTO Dark Command',
      sources: {
        'carto-dark-proxied': {
          type: 'raster',
          tiles: [`${tileOrigin}/api/v1/map/tiles/{z}/{x}/{y}`],
          tileSize: 256,
          attribution: '&copy; CARTO &copy; OpenStreetMap contributors | Synthetic Network Overlay',
        },
        'local-backdrop': {
          type: 'geojson',
          data: buildLocalBackdropGeoJson(),
        },
        zones: {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
        pipelines: {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
        'flow-particles': {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
      },
      layers: [
        {
          id: 'bg-canvas',
          type: 'background',
          paint: { 'background-color': '#09090B' },
        },
        {
          id: 'carto-dark-tiles',
          type: 'raster',
          source: 'carto-dark-proxied',
          paint: {
            'raster-opacity': 0.92,
            'raster-brightness-max': 0.95,
            'raster-contrast': 0.14,
          },
        },
        {
          id: 'local-grid-lines',
          type: 'line',
          source: 'local-backdrop',
          paint: {
            'line-color': '#27272A',
            'line-width': 0.65,
            'line-opacity': 0.35,
          },
        },
        {
          id: 'zones-fill',
          type: 'fill',
          source: 'zones',
          paint: {
            'fill-color': ['get', 'color'],
            'fill-opacity': ['case', ['==', ['get', 'selected'], true], 0.3, 0.14],
          },
        },
        {
          id: 'zones-outline-glow',
          type: 'line',
          source: 'zones',
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['case', ['==', ['get', 'selected'], true], 5, 2.5],
            'line-blur': 3,
            'line-opacity': 0.45,
          },
        },
        {
          id: 'zones-outline',
          type: 'line',
          source: 'zones',
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['case', ['==', ['get', 'selected'], true], 2.2, 1.4],
            'line-opacity': 0.95,
          },
        },
        {
          id: 'pipelines-glow',
          type: 'line',
          source: 'pipelines',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['case', ['==', ['get', 'kind'], 'transmission'], 9, 5.5],
            'line-blur': 4,
            'line-opacity': 0.32,
          },
        },
        {
          id: 'pipelines-core',
          type: 'line',
          source: 'pipelines',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['case', ['==', ['get', 'kind'], 'transmission'], 3.2, 2.1],
            'line-opacity': 0.92,
          },
        },
        {
          id: 'pipelines-flow-dash',
          type: 'line',
          source: 'pipelines',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#E0F7FF',
            'line-width': 1.2,
            'line-dasharray': [1.5, 3.5],
            'line-opacity': 0.72,
          },
        },
        {
          id: 'flow-particles-glow',
          type: 'circle',
          source: 'flow-particles',
          paint: {
            'circle-radius': 6,
            'circle-color': ['get', 'color'],
            'circle-opacity': 0.35,
            'circle-blur': 0.6,
          },
        },
        {
          id: 'flow-particles-core',
          type: 'circle',
          source: 'flow-particles',
          paint: {
            'circle-radius': 2.6,
            'circle-color': '#FAFAFA',
            'circle-opacity': 0.95,
          },
        },
      ],
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: [78.968, 20.933],
      zoom: 12.15,
      pitch: 36,
      bearing: -8,
      attributionControl: false,
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-left')

    map.on('load', () => {
      setMapReady(true)
    })

    map.on('click', 'zones-fill', (e: maplibregl.MapLayerMouseEvent) => {
      const feat = e.features?.[0]
      const zid = feat?.properties?.id as string | undefined
      if (zid) {
        onSelectZone(zid)
      }
    })

    map.on('mouseenter', 'zones-fill', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'zones-fill', () => {
      map.getCanvas().style.cursor = ''
    })

    map.on('error', () => {})

    mapRef.current = map

    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
  }, [onSelectZone])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    map.easeTo({
      pitch: is3D ? 42 : 0,
      bearing: is3D ? -10 : 0,
      duration: 600,
    })
  }, [is3D, mapReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const zoneSrc = map.getSource('zones') as maplibregl.GeoJSONSource | undefined
    if (zoneSrc) {
      const features: GeoJSON.Feature[] = filteredZones.map((z) => ({
        type: 'Feature',
        properties: {
          id: z.id,
          name: z.name,
          color: statusColor(z.status),
          selected: z.id === selectedZoneId,
        },
        geometry: {
          type: 'Polygon',
          coordinates: z.polygon_geojson.coordinates,
        },
      }))
      zoneSrc.setData({ type: 'FeatureCollection', features })
    }

    const pipeSrc = map.getSource('pipelines') as maplibregl.GeoJSONSource | undefined
    if (pipeSrc) {
      const features: GeoJSON.Feature[] = overview.pipelines
        .filter((p) => statusFilter === 'all' || filteredZoneIds.has(p.zone_id))
        .map((p) => ({
          type: 'Feature',
          properties: {
            id: p.id,
            kind: p.kind,
            color:
              p.status === 'critical'
                ? '#EF4444'
                : p.status === 'warning'
                  ? '#F59E0B'
                  : p.kind === 'transmission'
                    ? '#0EA5E9'
                    : '#22D3EE',
          },
          geometry: {
            type: 'LineString',
            coordinates: p.coordinates,
          },
        }))
      pipeSrc.setData({ type: 'FeatureCollection', features })
    }

    const setVis = (ids: string[], visible: boolean) => {
      for (const id of ids) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
        }
      }
    }

    setVis(['zones-fill', 'zones-outline-glow', 'zones-outline'], visibleLayers.zones)
    setVis(
      [
        'pipelines-glow',
        'pipelines-core',
        'pipelines-flow-dash',
        'flow-particles-glow',
        'flow-particles-core',
      ],
      visibleLayers.pipelines,
    )
  }, [
    mapReady,
    filteredZones,
    filteredZoneIds,
    overview.pipelines,
    selectedZoneId,
    statusFilter,
    visibleLayers,
  ])

  useEffect(() => {
    if (!mapReady) return
    let rafId = 0
    const start = performance.now()

    const animate = (now: number) => {
      const map = mapRef.current
      if (!map) return
      const elapsed = (now - start) / 1000
      const src = map.getSource('flow-particles') as maplibregl.GeoJSONSource | undefined
      if (src && visibleLayers.pipelines) {
        const particles: GeoJSON.Feature[] = []
        const activePipes = pipelinesRef.current.filter(
          (p) => statusFilter === 'all' || filteredZoneIds.has(p.zone_id),
        )
        for (const pipe of activePipes) {
          const speed = Math.max(0.12, Math.min(0.45, pipe.flow_m3_hr / 550))
          const beadColor =
            pipe.status === 'critical'
              ? '#EF4444'
              : pipe.status === 'warning'
                ? '#F59E0B'
                : '#22D3EE'
          for (let k = 0; k < 3; k++) {
            const t = (elapsed * speed + k / 3) % 1
            const coord = interpolateLine(pipe.coordinates, t)
            particles.push({
              type: 'Feature',
              properties: { color: beadColor },
              geometry: { type: 'Point', coordinates: coord },
            })
          }
        }
        src.setData({ type: 'FeatureCollection', features: particles })
      }
      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(rafId)
  }, [mapReady, visibleLayers.pipelines, statusFilter, filteredZoneIds])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    const addMarker = (lng: number, lat: number, el: HTMLElement, onClick: () => void) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation()
        onClick()
      })
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([lng, lat])
        .addTo(map)
      markersRef.current.push(marker)
    }

    if (visibleLayers.reservoirs) {
      for (const r of overview.reservoirs) {
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        el.innerHTML = `
          <div class="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#0EA5E9] bg-[#09090B]/95 text-[#38BDF8] shadow-[0_0_16px_rgba(14,165,233,0.45)] transition-transform group-hover:scale-110">
            <span class="absolute inset-0 rounded-full border border-[#0EA5E9] animate-pulse-ring"></span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>
          </div>
          <div class="mt-1 whitespace-nowrap rounded bg-[#09090B]/95 px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-[#38BDF8] border border-[#27272A] text-center">
            WTP ${formatNum(r.current_supply_m3_hr, 0)} m³/h
          </div>
        `
        addMarker(r.longitude, r.latitude, el, () => {
          setInspectedEntity({ kind: 'reservoir', data: r })
        })
      }

      for (const p of overview.pump_stations) {
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        el.innerHTML = `
          <div class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#38BDF8]/70 bg-[#111114]/95 text-[#38BDF8] transition-transform group-hover:scale-110">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
          </div>
        `
        addMarker(p.longitude, p.latitude, el, () => {
          setInspectedEntity({ kind: 'pump', data: p })
        })
      }
    }

    for (const s of overview.sensors) {
      if (statusFilter !== 'all' && !filteredZoneIds.has(s.zone_id)) continue
      const zone = overview.zones.find((z) => z.id === s.zone_id)
      const zStatus = zone?.status ?? 'normal'
      const color = statusColor(zStatus)

      if (s.sensor_type === 'tank_level') {
        if (!visibleLayers.tanks) continue
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        el.innerHTML = `
          <div class="flex flex-col items-center">
            <div class="flex h-7 w-7 items-center justify-center rounded-lg border bg-[#09090B]/95 transition-transform group-hover:scale-110" style="border-color: #22D3EE; color: #22D3EE;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 6h16v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"/><path d="M4 12h16"/></svg>
            </div>
            <span class="mt-0.5 rounded bg-[#09090B]/95 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#22D3EE] border border-[#27272A]">
              ${s.latest_value !== null ? `${s.latest_value.toFixed(0)}%` : '—'}
            </span>
          </div>
        `
        addMarker(s.longitude, s.latitude, el, () => {
          onSelectSensor(s.id)
          setInspectedEntity({ kind: 'sensor', data: s })
        })
      } else {
        if (!visibleLayers.sensors) continue
        const isSelected = s.id === selectedSensorId
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        el.innerHTML = `
          <div class="relative flex items-center justify-center">
            <span class="absolute h-4 w-4 rounded-full animate-pulse-ring" style="border: 1.5px solid ${color};"></span>
            <div class="h-3 w-3 rounded-full border-2 border-[#09090B] transition-transform group-hover:scale-125 ${isSelected ? 'scale-125 ring-2 ring-white' : ''}" style="background:${color}; box-shadow: 0 0 10px ${color};"></div>
          </div>
        `
        addMarker(s.longitude, s.latitude, el, () => {
          onSelectSensor(s.id)
          setInspectedEntity({ kind: 'sensor', data: s })
        })
      }
    }

    // Zone Google/OSM Locality Labels (compact & positioned along zone upper edge to avoid sensor overlap)
    if (visibleLayers.zones) {
      for (const z of filteredZones) {
        const el = document.createElement('div')
        el.className = 'pointer-events-auto cursor-pointer select-none'
        const shortLabels: Record<string, string> = {
          'zone-a': 'Butibori Town',
          'zone-b': 'MIDC Ph-I · Bharkas',
          'zone-c': 'Takalghat Town',
          'zone-d': 'NH-44 Civil Hub',
          'zone-e': 'Ph-II · J-Layout',
          'zone-f': 'Ph-II · Pipri/BSF',
          'zone-g': 'Mandawa · Kanholibara',
          'zone-h': 'Kolar · Umred Rd',
        }
        const shortName = shortLabels[z.id] ?? z.name.replace(' (Synthetic)', '')
        const polyCoords = z.polygon_geojson?.coordinates?.[0] ?? []
        const maxLat = polyCoords.length
          ? Math.max(...polyCoords.map((c) => c[1]))
          : z.center_lat + 0.004
        const minLat = polyCoords.length
          ? Math.min(...polyCoords.map((c) => c[1]))
          : z.center_lat - 0.004
        const labelLat =
          z.id === 'zone-a' || z.id === 'zone-h' ? minLat - 0.0008 : maxLat - 0.0004
        const labelLng =
          z.id === 'zone-f'
            ? z.center_lng - 0.0025
            : z.id === 'zone-h'
              ? z.center_lng + 0.003
              : z.id === 'zone-a'
                ? z.center_lng - 0.0018
                : z.center_lng
        el.innerHTML = `
          <div class="rounded-md border border-[#27272A] bg-[#09090B]/92 px-1.5 py-0.5 text-[10px] font-medium text-[#FAFAFA] shadow-md backdrop-blur-sm hover:border-[#0EA5E9] whitespace-nowrap">
            <span class="font-mono-num text-[#22D3EE] mr-1">${z.code}</span>${shortName}
          </div>
        `
        addMarker(labelLng, labelLat, el, () => {
          onSelectZone(z.id)
        })
      }
    }

    // Road Roundabouts & Junction Rings ("Maps Rounds") with hover tooltip labels
    if (visibleLayers.roundabouts) {
      for (const rb of overview.roundabouts ?? []) {
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        const isRnd = rb.kind === 'roundabout'
        el.innerHTML = `
          <div class="relative flex flex-col items-center">
            <div class="flex ${isRnd ? 'h-5 w-5 rounded-full border-2 border-[#38BDF8]' : 'h-3.5 w-3.5 rounded-full border border-[#A1A1AA]'} items-center justify-center bg-[#09090B]/95 shadow-[0_0_10px_rgba(56,189,248,0.45)] transition-transform group-hover:scale-125">
              <span class="h-1.5 w-1.5 rounded-full ${isRnd ? 'bg-[#22D3EE]' : 'bg-[#FAFAFA]'}"></span>
            </div>
            <span class="pointer-events-none absolute -top-6 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap rounded bg-[#09090B]/95 px-1.5 py-0.5 text-[9px] font-medium text-[#38BDF8] border border-[#27272A] shadow-lg">${rb.name.split('(')[0].trim()}</span>
          </div>
        `
        addMarker(rb.longitude, rb.latitude, el, () => {
          setInspectedEntity({ kind: 'roundabout', data: rb })
        })
      }
    }

    // Acoustic & Hydraulic Suspected Leak Pinpoint Markers
    if (visibleLayers.leaks) {
      for (const leak of suspectedLeaks) {
        if (statusFilter !== 'all' && !filteredZoneIds.has(leak.zone_id)) continue
        if (leak.leak_longitude === null || leak.leak_latitude === null) continue
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        const pinColor = leak.status === 'critical' ? '#EF4444' : '#F59E0B'
        el.innerHTML = `
          <div class="flex flex-col items-center">
            <div class="relative flex h-8 w-8 items-center justify-center rounded-full border-2 bg-[#09090B]/95 shadow-[0_0_20px_rgba(239,68,68,0.65)] transition-transform group-hover:scale-110" style="border-color:${pinColor}; color:${pinColor};">
              <span class="absolute inset-0 rounded-full animate-pulse-ring" style="border: 1.5px solid ${pinColor};"></span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/></svg>
            </div>
            <span class="mt-0.5 whitespace-nowrap rounded bg-[#09090B]/95 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold border" style="border-color:${pinColor}; color:${pinColor};">
              LEAK ~${Math.round(leak.estimated_leak_distance_m)}m
            </span>
          </div>
        `
        addMarker(leak.leak_longitude, leak.leak_latitude, el, () => {
          setInspectedEntity({ kind: 'leak', data: leak })
        })
      }
    }

    // SolarFlow Distributed Solar Monitoring Stations (#F59E0B amber layer)
    if (visibleLayers.solar_monitoring_stations) {
      for (const st of overview.solar_stations ?? []) {
        if (statusFilter !== 'all' && !filteredZoneIds.has(st.zone_id)) continue
        const el = document.createElement('div')
        el.className = 'group relative cursor-pointer select-none'
        const isWarn = st.status !== 'normal'
        const borderCol = st.status === 'critical' ? '#EF4444' : '#F59E0B'
        el.innerHTML = `
          <div class="relative flex flex-col items-center">
            <div class="relative flex h-7 w-7 items-center justify-center rounded-lg border-2 bg-[#09090B]/95 shadow-[0_0_16px_rgba(245,158,11,0.5)] transition-transform group-hover:scale-115" style="border-color: ${borderCol}; color: #F59E0B;">
              <span class="absolute inset-0 rounded-lg animate-pulse-ring" style="border: 1px solid ${borderCol};"></span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
            </div>
            <span class="pointer-events-none absolute -bottom-5 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap rounded bg-[#09090B]/95 px-1.5 py-0.5 font-mono-num text-[9px] font-semibold border ${isWarn ? 'border-[#EF4444] text-[#F87171]' : 'border-[#F59E0B]/50 text-[#F59E0B]'} shadow-lg">
              ${st.id} · ${Math.round(st.solar_generation_watts)}W · ${Math.round(st.battery_percentage)}%
            </span>
          </div>
        `
        addMarker(st.longitude, st.latitude, el, () => {
          setInspectedEntity({ kind: 'solar', data: st })
        })
      }
    }
  }, [
    mapReady,
    overview.reservoirs,
    overview.pump_stations,
    overview.sensors,
    overview.zones,
    overview.roundabouts,
    overview.solar_stations,
    filteredZones,
    suspectedLeaks,
    visibleLayers,
    statusFilter,
    filteredZoneIds,
    selectedSensorId,
    onSelectSensor,
    onSelectZone,
  ])

  const resetCamera = () => {
    mapRef.current?.flyTo({
      center: [78.968, 20.933],
      zoom: 12.15,
      pitch: is3D ? 36 : 0,
      bearing: is3D ? -8 : 0,
      duration: 750,
    })
  }

  const toggleLayer = (k: LayerKey) => {
    setVisibleLayers((prev) => ({ ...prev, [k]: !prev[k] }))
  }

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-[#27272A] bg-[#09090B]',
        heightClass,
      )}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Left Network Status Filter Strip */}
      <div className="pointer-events-auto absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-[#27272A] bg-[#111114]/95 p-1 backdrop-blur-md">
        {(['all', 'normal', 'warning', 'critical'] as StatusFilter[]).map((st) => {
          const active = statusFilter === st
          const dotColor =
            st === 'normal'
              ? 'bg-[#22C55E]'
              : st === 'warning'
                ? 'bg-[#F59E0B]'
                : st === 'critical'
                  ? 'bg-[#EF4444]'
                  : 'bg-[#22D3EE]'
          return (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer',
                active
                  ? 'bg-[#18181B] text-[#FAFAFA] ring-1 ring-[#3F3F46]'
                  : 'text-[#A1A1AA] hover:text-[#FAFAFA]',
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', dotColor)} />
              {st}
            </button>
          )
        })}
      </div>

      {/* Top-Right View & Layer Toolbar */}
      <div className="pointer-events-auto absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <Button
          size="sm"
          variant={is3D ? 'cyan' : 'secondary'}
          onClick={() => setIs3D((v) => !v)}
          title="Toggle 2D / 3D Tilted Command View"
        >
          <Box className="h-3.5 w-3.5" />
          {is3D ? '3D Pitch' : '2D Flat'}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={resetCamera}
          title="Reset center to Butibori (20.95°N, 79.00°E)"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
        <Button
          size="sm"
          variant={layersOpen ? 'default' : 'secondary'}
          onClick={() => setLayersOpen((v) => !v)}
        >
          <Layers className="h-3.5 w-3.5" />
          Layers
        </Button>
      </div>

      {/* Left Floating Layer Toggle Drawer */}
      <AnimatePresence>
        {layersOpen && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-auto absolute top-14 left-3 z-10 w-52 rounded-xl border border-[#27272A] bg-[#111114]/95 p-3 backdrop-blur-md shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
              <span>Network Layers</span>
              <Compass className="h-3.5 w-3.5 text-[#22D3EE]" />
            </div>
            <div className="space-y-1 text-xs">
              {(
                [
                  { key: 'reservoirs', label: 'Reservoirs & Pumps', color: '#0EA5E9' },
                  { key: 'tanks', label: 'Storage Tanks', color: '#22D3EE' },
                  { key: 'pipelines', label: 'Road Pipelines (12)', color: '#38BDF8' },
                  { key: 'roundabouts', label: 'Map Roundabouts', color: '#38BDF8' },
                  { key: 'zones', label: 'Supply Zones (8)', color: '#22C55E' },
                  { key: 'sensors', label: `Flow Meters (${overview.sensors.length})`, color: '#F59E0B' },
                  { key: 'solar_monitoring_stations', label: `Solar Stations (${overview.solar_stations?.length ?? 0})`, color: '#F59E0B' },
                  { key: 'leaks', label: 'Acoustic Leak Pins', color: '#EF4444' },
                ] as { key: LayerKey; label: string; color: string }[]
              ).map((item) => (
                <button
                  key={item.key}
                  onClick={() => toggleLayer(item.key)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-2 py-1.5 transition-colors cursor-pointer',
                    visibleLayers[item.key]
                      ? 'bg-[#18181B] text-[#FAFAFA]'
                      : 'text-[#71717A] hover:bg-[#18181B]/40',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: visibleLayers[item.key] ? item.color : '#3F3F46',
                      }}
                    />
                    {item.label}
                  </span>
                  <span className="text-[10px] font-mono-num">
                    {visibleLayers[item.key] ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right-Side Detailed Inspector Drawer */}
      <AnimatePresence>
        {inspectedEntity && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-auto absolute top-14 right-3 z-20 w-80 max-h-[calc(100%-5rem)] overflow-y-auto rounded-xl border border-[#27272A] bg-[#111114]/95 p-4 backdrop-blur-xl shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#27272A] pb-2.5">
              <div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="cyan">SYNTHETIC</Badge>
                  {inspectedEntity.kind === 'zone' && (
                    <Badge
                      variant={
                        inspectedEntity.data.status === 'critical'
                          ? 'danger'
                          : inspectedEntity.data.status === 'warning'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {inspectedEntity.data.status.toUpperCase()}
                    </Badge>
                  )}
                  {inspectedEntity.kind === 'leak' && (
                    <Badge variant="danger">ACOUSTIC PIN</Badge>
                  )}
                  {inspectedEntity.kind === 'roundabout' && (
                    <Badge variant="default">MAP JUNCTION</Badge>
                  )}
                  {inspectedEntity.kind === 'solar' && (
                    <Badge variant={inspectedEntity.data.status === 'normal' ? 'warning' : 'danger'}>
                      SOLARFLOW · {inspectedEntity.data.controller_type}
                    </Badge>
                  )}
                </div>
                <h4 className="mt-1.5 text-sm font-semibold text-[#FAFAFA]">
                  {inspectedEntity.kind === 'leak'
                    ? inspectedEntity.data.pipe_name
                    : inspectedEntity.data.name}
                </h4>
              </div>
              <button
                onClick={() => {
                  setInspectedEntity(null)
                  onSelectZone(null)
                  onSelectSensor(null)
                }}
                className="rounded-md p-1 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inspectedEntity.kind === 'leak' && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-2.5">
                    <div className="text-[#A1A1AA]">Distance from A</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#F87171]">
                      {formatNum(inspectedEntity.data.estimated_leak_distance_m, 0)} m
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-2.5">
                    <div className="text-[#A1A1AA]">Continuity Loss</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#FBBF24]">
                      {formatNum(inspectedEntity.data.continuity_delta_q_m3_hr)} m³/hr
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5 rounded-lg border border-[#27272A] bg-[#18181B]/60 p-2.5">
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Darcy Expected Drop</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.darcy_expected_drop_kpa)} kPa
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Measured Drop</span>
                    <span className="font-mono-num text-[#F87171]">
                      {formatNum(inspectedEntity.data.measured_pressure_drop_kpa)} kPa
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Bernoulli Head Loss</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.energy_head_loss_m)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Wave Speed / Δt</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.wave_speed_c_m_s, 0)} m/s ·{' '}
                      {formatNum(inspectedEntity.data.acoustic_delta_t_ms)} ms
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 p-2.5 text-[#FECACA]">
                  <Crosshair className="h-4 w-4 shrink-0 mt-0.5 text-[#F87171]" />
                  <span>{inspectedEntity.data.summary}</span>
                </div>
              </div>
            )}

            {inspectedEntity.kind === 'zone' && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[#09090B] p-2.5 border border-[#27272A]">
                    <div className="text-[#A1A1AA]">Forecast Demand</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#22D3EE]">
                      {formatNum(inspectedEntity.data.predicted_demand)} m³/hr
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#09090B] p-2.5 border border-[#27272A]">
                    <div className="text-[#A1A1AA]">Allocated Supply</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#4ADE80]">
                      {formatNum(inspectedEntity.data.allocated_supply)} m³/hr
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#09090B] p-2.5 border border-[#27272A]">
                    <div className="text-[#A1A1AA]">Tank Level</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#FAFAFA]">
                      {formatNum(inspectedEntity.data.tank_level_pct)}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#09090B] p-2.5 border border-[#27272A]">
                    <div className="text-[#A1A1AA]">Loss Indicator</div>
                    <div
                      className={cn(
                        'mt-0.5 font-mono-num text-sm font-semibold',
                        inspectedEntity.data.distribution_loss_pct > 14
                          ? 'text-[#FBBF24]'
                          : 'text-[#FAFAFA]',
                      )}
                    >
                      {formatNum(inspectedEntity.data.distribution_loss_pct)}%
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-[#27272A] bg-[#18181B]/60 p-2.5">
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Inlet / Outlet Flow</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.current_inlet_flow)} /{' '}
                      {formatNum(inspectedEntity.data.current_outlet_flow)} m³/hr
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Consumption</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.current_consumption)} m³/hr
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Unmet Demand</span>
                    <span
                      className={cn(
                        'font-mono-num font-semibold',
                        inspectedEntity.data.unmet_demand > 0.1
                          ? 'text-[#F87171]'
                          : 'text-[#4ADE80]',
                      )}
                    >
                      {formatNum(inspectedEntity.data.unmet_demand)} m³/hr
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Min Essential Req.</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.minimum_service_requirement)} m³/hr
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Priority Weight</span>
                    <span className="font-mono-num">
                      {inspectedEntity.data.priority_weight.toFixed(2)}
                    </span>
                  </div>
                </div>

                {inspectedEntity.data.active_anomalies > 0 && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-2.5 text-[#FDE68A]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                    <span>
                      {inspectedEntity.data.active_anomalies} active investigation alert(s) in this
                      zone. Indicator only — inspect telemetry in Anomalies or Leak Localization.
                    </span>
                  </div>
                )}
              </div>
            )}

            {inspectedEntity.kind === 'sensor' && (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <div className="flex items-center justify-between text-[#A1A1AA]">
                    <span>Sensor ID</span>
                    <span className="font-mono-num text-[#22D3EE]">{inspectedEntity.data.id}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[#A1A1AA]">Latest Reading</span>
                    <span className="font-mono-num text-lg font-bold text-[#FAFAFA]">
                      {formatNum(inspectedEntity.data.latest_value)}{' '}
                      <span className="text-xs font-normal text-[#71717A]">
                        {inspectedEntity.data.unit}
                      </span>
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5 rounded-lg border border-[#27272A] bg-[#18181B]/60 p-2.5">
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Type</span>
                    <span className="capitalize">
                      {inspectedEntity.data.sensor_type.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Zone</span>
                    <span className="font-mono-num">{inspectedEntity.data.zone_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Coordinates (Approx.)</span>
                    <span className="font-mono-num">
                      {inspectedEntity.data.latitude.toFixed(4)},{' '}
                      {inspectedEntity.data.longitude.toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {inspectedEntity.kind === 'reservoir' && (
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center gap-2 rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <Droplets className="h-5 w-5 text-[#0EA5E9]" />
                  <div>
                    <div className="text-[#A1A1AA]">Current Supply Output</div>
                    <div className="font-mono-num text-base font-bold">
                      {formatNum(inspectedEntity.data.current_supply_m3_hr)} m³/hr
                    </div>
                  </div>
                </div>
                <div className="flex justify-between px-1">
                  <span className="text-[#A1A1AA]">Storage Capacity</span>
                  <span className="font-mono-num">
                    {formatNum(inspectedEntity.data.capacity_m3, 0)} m³
                  </span>
                </div>
              </div>
            )}

            {inspectedEntity.kind === 'pump' && (
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center gap-2 rounded-lg border border-[#27272A] bg-[#09090B] p-3">
                  <Gauge className="h-5 w-5 text-[#22D3EE]" />
                  <div>
                    <div className="text-[#A1A1AA]">Active Pumping Flow</div>
                    <div className="font-mono-num text-base font-bold">
                      {formatNum(inspectedEntity.data.current_flow_m3_hr)} /{' '}
                      {formatNum(inspectedEntity.data.rated_flow_m3_hr)} m³/hr
                    </div>
                  </div>
                </div>
              </div>
            )}

            {inspectedEntity.kind === 'roundabout' && (
              <div className="mt-3 space-y-2 text-xs">
                <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-3 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Node Classification</span>
                    <span className="capitalize font-medium text-[#38BDF8]">
                      {inspectedEntity.data.kind}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Coordinates</span>
                    <span className="font-mono-num">
                      {inspectedEntity.data.latitude.toFixed(5)},{' '}
                      {inspectedEntity.data.longitude.toFixed(5)}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#A1A1AA]">
                  Pipeline trunks route along real public map roads and junction rings around this
                  node.
                </p>
              </div>
            )}

            {inspectedEntity.kind === 'solar' && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-2.5">
                    <div className="text-[#A1A1AA]">Solar Output</div>
                    <div className="mt-0.5 flex items-center gap-1 font-mono-num text-sm font-semibold text-[#F59E0B]">
                      <Sun className="h-3.5 w-3.5" />
                      {formatNum(inspectedEntity.data.solar_generation_watts)} W
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#27272A] bg-[#09090B] p-2.5">
                    <div className="text-[#A1A1AA]">Battery Reserve</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#4ADE80]">
                      {formatNum(inspectedEntity.data.battery_percentage)}%
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5 rounded-lg border border-[#27272A] bg-[#18181B]/60 p-2.5">
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Station Load</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.energy_consumption_watts)} W
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Est. Backup</span>
                    <span className="font-mono-num text-[#22D3EE]">
                      {formatNum(inspectedEntity.data.estimated_backup_hours)} hrs
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Connectivity</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#FAFAFA]">
                      <Radio className="h-3 w-3 text-[#22C55E]" />
                      {inspectedEntity.data.connectivity_status} ({inspectedEntity.data.rssi_dbm} dBm)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A1AA]">Panel / Battery</span>
                    <span className="font-mono-num">
                      {formatNum(inspectedEntity.data.panel_capacity_watts, 0)} Wp /{' '}
                      {formatNum(inspectedEntity.data.battery_capacity_wh, 0)} Wh
                    </span>
                  </div>
                </div>
                <div className="text-[11px] text-[#71717A]">
                  Simulated ESP32 energy telemetry; isolated from water flow calculations.
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Data Integrity & Coordinates Pill */}
      <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden xl:flex items-center gap-2 rounded-lg border border-[#27272A] bg-[#111114]/95 px-3 py-1.5 text-[11px] text-[#A1A1AA] backdrop-blur-md">
        <Waves className="h-3.5 w-3.5 text-[#22D3EE]" />
        <span>
          Butibori &amp; MIDC (~20.93°N, 78.97°E) ·{' '}
          <strong className="text-[#FAFAFA]">Road-Aligned</strong>
        </span>
        {immersive && (
          <span className="inline-flex items-center gap-1 border-l border-[#27272A] pl-2 font-mono-num text-[#FAFAFA]">
            <Activity className="h-3 w-3 text-[#22C55E]" />
            {overview.sensors.length} Meters
          </span>
        )}
      </div>

      {/* Bottom-left quick 8-zone selector chips */}
      <div className="pointer-events-auto absolute bottom-3 left-14 z-10 hidden sm:flex max-w-[calc(100%-24rem)] xl:max-w-[calc(100%-29rem)] items-center gap-1 overflow-x-auto rounded-lg border border-[#27272A] bg-[#111114]/95 p-1 backdrop-blur-md">
        {overview.zones.map((z) => (
          <button
            key={z.id}
            onClick={() => {
              onSelectZone(z.id)
              mapRef.current?.flyTo({
                center: [z.center_lng, z.center_lat],
                zoom: 13.6,
                duration: 700,
              })
            }}
            title={z.name}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer',
              selectedZoneId === z.id
                ? 'bg-[#18181B] text-[#FAFAFA] ring-1 ring-[#0EA5E9]'
                : 'text-[#A1A1AA] hover:bg-[#18181B]/60 hover:text-[#FAFAFA]',
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: statusColor(z.status) }}
            />
            {z.code.replace('Zone ', 'Z-')}
          </button>
        ))}
        {immersive ? (
          <span className="px-1.5 text-[10px] text-[#71717A]">
            <Maximize2 className="inline h-3 w-3" />
          </span>
        ) : (
          <span className="px-1.5 text-[10px] text-[#71717A]">
            <Minimize2 className="inline h-3 w-3" />
          </span>
        )}
      </div>
    </div>
  )
}
