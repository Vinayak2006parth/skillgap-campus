export interface SourceStyleMeta {
  label: string;
  bg: string;
  color: string;
  border: string;
}

export function getJobSourceStyle(source: string): SourceStyleMeta {
  const s = (source || "").toLowerCase();
  if (s.includes("linkedin")) {
    return {
      label: "LinkedIn",
      bg: "rgba(10, 102, 194, 0.18)",
      color: "#60A5FA",
      border: "rgba(10, 102, 194, 0.35)",
    };
  }
  if (s.includes("naukri")) {
    return {
      label: "Naukri.com",
      bg: "rgba(56, 189, 248, 0.16)",
      color: "#38BDF8",
      border: "rgba(56, 189, 248, 0.35)",
    };
  }
  if (s.includes("internshala")) {
    return {
      label: "Internshala",
      bg: "rgba(45, 212, 191, 0.16)",
      color: "#2DD4BF",
      border: "rgba(45, 212, 191, 0.35)",
    };
  }
  if (s.includes("instagram") || s === "ig") {
    return {
      label: "Instagram Career",
      bg: "rgba(236, 72, 153, 0.16)",
      color: "#F472B6",
      border: "rgba(236, 72, 153, 0.35)",
    };
  }
  if (s.includes("web_scrape")) {
    return {
      label: "Career (.com)",
      bg: "rgba(167, 139, 250, 0.16)",
      color: "#A78BFA",
      border: "rgba(167, 139, 250, 0.35)",
    };
  }
  return {
    label: "Google Jobs",
    bg: "rgba(52, 211, 153, 0.15)",
    color: "#34D399",
    border: "rgba(52, 211, 153, 0.32)",
  };
}
