import { useEffect, useRef } from "react";
import L from "leaflet";

/**
 * Clean Leaflet map using Voyager/OSM tiles with optional A -> B route polyline.
 */
export function CabMap({ center = [77.15, 28.62], markers = [], route = null, height = "250px" }) {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);

    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        const map = L.map(containerRef.current, { zoomControl: false }).setView([center[1], center[0]], 11);
        L.control.zoom({ position: "bottomright" }).addTo(map);

        L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
            attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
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
        const boundsPoints = [];

        if (Array.isArray(route) && route.length === 2) {
            const latLngs = route.map(([lng, lat]) => [lat, lng]);
            L.polyline(latLngs, { color: "#4f46e5", weight: 4, opacity: 0.8, dashArray: "6 6" }).addTo(layer);
            boundsPoints.push(...latLngs);
        }

        const valid = markers.filter((m) => Array.isArray(m.coordinates) && m.coordinates.length === 2);
        for (const m of valid) {
            const [lng, lat] = m.coordinates;
            boundsPoints.push([lat, lng]);
            L.circleMarker([lat, lng], {
                radius: m.exact ? 9 : 8,
                color: "#ffffff",
                fillColor: m.exact ? "#10b981" : "#4f46e5",
                fillOpacity: 0.95,
                weight: 2.5
            })
                .bindPopup(m.label || "Cab")
                .addTo(layer);
        }

        if (boundsPoints.length > 1) {
            map.fitBounds(L.latLngBounds(boundsPoints), { padding: [28, 28], maxZoom: 14 });
        } else if (boundsPoints.length === 1) {
            map.setView(boundsPoints[0], 13);
        }
    }, [markers, route]);

    return (
        <div
            ref={containerRef}
            style={{ height }}
            className="w-full overflow-hidden rounded-2xl border border-slate-200/90 shadow-inner"
            aria-label="Cab location map"
        />
    );
}
