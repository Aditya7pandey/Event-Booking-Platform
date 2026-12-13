import {
  Briefcase,
  Calendar,
  Cpu,
  Music,
  Palette,
  Trophy,
} from "lucide-react";

interface ArtTone {
  bg: string;
  accent: string;
  tint: string;
  Icon: typeof Calendar;
}

function getEventArtTone(category: string): ArtTone {
  const normalized = category.toLowerCase();
  if (
    normalized.includes("music") ||
    normalized.includes("concert") ||
    normalized.includes("rock") ||
    normalized.includes("jazz")
  ) {
    return {
      bg: "#eef2ff",
      accent: "#4f46e5",
      tint: "#c7d2fe",
      Icon: Music,
    };
  }
  if (
    normalized.includes("tech") ||
    normalized.includes("conference") ||
    normalized.includes("ai") ||
    normalized.includes("dev")
  ) {
    return {
      bg: "#f1f5f9",
      accent: "#4f46e5",
      tint: "#cbd5e1",
      Icon: Cpu,
    };
  }
  if (
    normalized.includes("sport") ||
    normalized.includes("match") ||
    normalized.includes("game")
  ) {
    return {
      bg: "#f1f5f9",
      accent: "#4338ca",
      tint: "#cbd5e1",
      Icon: Trophy,
    };
  }
  if (normalized.includes("business") || normalized.includes("summit")) {
    return {
      bg: "#eef2ff",
      accent: "#4338ca",
      tint: "#ddd6fe",
      Icon: Briefcase,
    };
  }
  if (
    normalized.includes("art") ||
    normalized.includes("culture") ||
    normalized.includes("theatre")
  ) {
    return {
      bg: "#f4f4f5",
      accent: "#4f46e5",
      tint: "#d4d4d8",
      Icon: Palette,
    };
  }
  return {
    bg: "#eef2ff",
    accent: "#4f46e5",
    tint: "#c7d2fe",
    Icon: Calendar,
  };
}

interface EventArtProps {
  category: string;
  imageUrl?: string;
  alt?: string;
  className?: string;
}

/** Displays the event image if provided, or a clean category-matched cover artwork. */
export function EventArt({ category, imageUrl, alt = "", className = "" }: EventArtProps) {
  if (imageUrl) {
    return (
      <div className={`event-art ${className}`.trim()}>
        <img src={imageUrl} alt={alt} className="event-art-img" />
      </div>
    );
  }

  const { bg, accent, tint, Icon } = getEventArtTone(category);

  return (
    <div
      className={`event-art ${className}`.trim()}
      style={{ backgroundColor: bg }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 320 180"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="event-art-svg"
      >
        <circle cx="268" cy="34" r="76" fill={tint} fillOpacity="0.45" />
        <circle cx="52" cy="154" r="64" fill={tint} fillOpacity="0.35" />
        <rect
          x="116"
          y="46"
          width="88"
          height="88"
          rx="20"
          fill="#ffffff"
          fillOpacity="0.88"
          stroke={tint}
          strokeWidth="1.2"
        />
      </svg>
      <div className="event-art-icon" style={{ color: accent }}>
        <Icon size={28} strokeWidth={1.75} />
      </div>
    </div>
  );
}
