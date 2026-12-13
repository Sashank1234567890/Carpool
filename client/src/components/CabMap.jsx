import { useEffect, useRef } from "react";
import L from "leaflet";

/**
 * Leaflet + OpenStreetMap map component.
 * Renders markers for `[lng, lat]` GeoJSON coordinates.
 */
export function CabMap({ center = [77.13, 28.81], markers = [], height = "240px" }) {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);

    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        const map = L.map(containerRef.current).setView([center[1], center[0]], 12);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19
        }).addTo(map);

        layerRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;

        return () => {
            map.remove();
            mapRef.current = null;
            layerRef.current = null;
        };
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        const layer = layerRef.current;
        if (!map || !layer) return;

        layer.clearLayers();

        const valid = markers.filter((m) => Array.isArray(m.coordinates) && m.coordinates.length === 2);
        for (const m of valid) {
            const [lng, lat] = m.coordinates;
            L.circleMarker([lat, lng], {
                radius: 8,
                color: m.exact ? "#059669" : "#4f46e5",
                fillColor: m.exact ? "#10b981" : "#6366f1",
                fillOpacity: 0.85,
                weight: 2
            })
                .bindPopup(m.label || "Cab")
                .addTo(layer);
        }

        if (valid.length > 0) {
            const [lng, lat] = valid[0].coordinates;
            map.setView([lat, lng], 13);
        }
    }, [markers]);

    return (
        <div
            ref={containerRef}
            style={{ height }}
            className="w-full overflow-hidden rounded-xl border border-slate-200"
            aria-label="Cab location map"
        />
    );
}
