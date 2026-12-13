export const KNOWN_LOCATIONS = [
    { name: "IIT Delhi", aliases: ["iit", "iit delhi", "iitd"], coordinates: [77.1925, 28.5450] },
    { name: "Hauz Khas", aliases: ["hauz khas", "hk"], coordinates: [77.2066, 28.5494] },
    { name: "DTU Campus", aliases: ["dtu", "rohini"], coordinates: [77.1180, 28.7495] },
    { name: "Connaught Place", aliases: ["cp", "connaught", "delhi", "new delhi"], coordinates: [77.2167, 28.6315] },
    { name: "IGI Airport T3", aliases: ["igi", "airport", "t3"], coordinates: [77.0880, 28.5562] },
    { name: "New Delhi Railway Station", aliases: ["railway", "ndls"], coordinates: [77.2219, 28.6428] },
    { name: "Noida Sector 62", aliases: ["noida", "sec 62", "sector 62"], coordinates: [77.3649, 28.6279] },
    { name: "Gurgaon CyberHub", aliases: ["gurgaon", "gurugram", "cyberhub", "haryana"], coordinates: [77.0888, 28.4950] },
    { name: "Meerut", aliases: ["meerut", "shastri nagar", "modipuram"], coordinates: [77.7064, 28.9845] },
    { name: "Ghaziabad", aliases: ["ghaziabad", "vaishali", "indirapuram"], coordinates: [77.4538, 28.6692] },
    { name: "Sonipat", aliases: ["sonipat", "murthal"], coordinates: [77.0151, 28.9931] },
    { name: "Panipat", aliases: ["panipat"], coordinates: [76.9635, 29.3909] },
    { name: "Rohtak", aliases: ["rohtak"], coordinates: [76.6066, 28.8955] },
    { name: "Faridabad", aliases: ["faridabad"], coordinates: [77.3178, 28.4089] }
];

export function resolveLocationCoords(text) {
    const q = (text || "").trim().toLowerCase();
    if (!q) return null;
    const found = KNOWN_LOCATIONS.find(
        (loc) => loc.name.toLowerCase().includes(q) || loc.aliases.some((a) => q.includes(a))
    );
    return found ? found.coordinates : null;
}
