export type SkillCategory =
  | "Frontend"
  | "Backend & APIs"
  | "Data & AI"
  | "Cloud & DevOps"
  | "Mobile & QA"
  | "CS & Design";

export interface SkillEntry {
  name: string;
  category: SkillCategory;
  aliases: string[];
}

export const DEFAULT_ROLES: string[] = [
  "Web Developer",
  "Data Analyst",
  "Software Engineer Intern",
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "Python Developer",
  "Data Scientist",
  "Machine Learning Engineer",
  "DevOps Engineer",
  "Cloud Engineer",
  "Android Developer",
  "QA / Automation Engineer",
  "UI/UX Designer",
  "Cybersecurity Analyst",
];

export const EXTRA_ROLE_SUGGESTIONS: string[] = [
  "MERN Stack Developer",
  "React Developer",
  "Next.js Developer",
  "Node.js Developer",
  "Java Developer",
  "Spring Boot Developer",
  "AI Engineer",
  "GenAI Engineer",
  "Data Engineer",
  "Business Analyst",
  "Product Analyst",
  "Flutter Developer",
  "iOS Developer",
  "Site Reliability Engineer",
  "Software Development Engineer",
];

export const ROLE_SUGGESTIONS: Record<string, string[]> = {
  "Web Developer": [
    "HTML",
    "CSS",
    "JavaScript",
    "TypeScript",
    "React",
    "Next.js",
    "Tailwind CSS",
    "Node.js",
    "REST APIs",
    "SQL",
    "Git",
    "Responsive Design",
  ],
  "Data Analyst": [
    "Excel",
    "SQL",
    "Python",
    "Power BI",
    "Tableau",
    "Pandas",
    "NumPy",
    "Statistics",
    "Data Visualization",
    "Data Cleaning",
    "MySQL",
    "PostgreSQL",
  ],
  "Software Engineer Intern": [
    "C++",
    "Java",
    "Python",
    "DSA",
    "OOP",
    "Git",
    "SQL",
    "HTML",
    "CSS",
    "JavaScript",
    "REST APIs",
    "Linux",
  ],
  "Full Stack Developer": [
    "HTML",
    "CSS",
    "JavaScript",
    "TypeScript",
    "React",
    "Next.js",
    "Node.js",
    "Express.js",
    "MongoDB",
    "PostgreSQL",
    "REST APIs",
    "Docker",
    "Git",
  ],
  "Frontend Developer": [
    "HTML",
    "CSS",
    "JavaScript",
    "TypeScript",
    "React",
    "Next.js",
    "Tailwind CSS",
    "Redux",
    "Responsive Design",
    "Jest",
    "Figma",
    "Git",
  ],
  "Backend Developer": [
    "Python",
    "Node.js",
    "Java",
    "FastAPI",
    "Django",
    "Spring Boot",
    "PostgreSQL",
    "MongoDB",
    "Redis",
    "REST APIs",
    "Docker",
    "Git",
  ],
  "Python Developer": [
    "Python",
    "FastAPI",
    "Django",
    "Flask",
    "SQL",
    "PostgreSQL",
    "REST APIs",
    "Pytest",
    "Pandas",
    "Docker",
    "Linux",
    "Git",
  ],
  "Data Scientist": [
    "Python",
    "SQL",
    "Pandas",
    "NumPy",
    "Scikit-learn",
    "Machine Learning",
    "Deep Learning",
    "Statistics",
    "Matplotlib",
    "Seaborn",
    "TensorFlow",
    "PyTorch",
  ],
  "Machine Learning Engineer": [
    "Python",
    "Machine Learning",
    "Deep Learning",
    "PyTorch",
    "TensorFlow",
    "Scikit-learn",
    "NLP",
    "OpenCV",
    "LangChain",
    "FastAPI",
    "Docker",
    "AWS",
  ],
  "DevOps Engineer": [
    "Linux",
    "Docker",
    "Kubernetes",
    "AWS",
    "CI/CD",
    "Terraform",
    "Jenkins",
    "Ansible",
    "Prometheus",
    "Grafana",
    "Git",
    "Python",
  ],
  "Cloud Engineer": [
    "AWS",
    "Azure",
    "GCP",
    "Linux",
    "Docker",
    "Kubernetes",
    "Terraform",
    "CI/CD",
    "Python",
    "Networking",
    "Git",
  ],
  "Android Developer": [
    "Kotlin",
    "Java",
    "Jetpack Compose",
    "Flutter",
    "Dart",
    "React Native",
    "Firebase",
    "REST APIs",
    "SQLite",
    "Git",
  ],
  "QA / Automation Engineer": [
    "Testing",
    "Selenium",
    "Playwright",
    "Cypress",
    "Java",
    "Python",
    "JavaScript",
    "REST APIs",
    "SQL",
    "Jest",
    "Pytest",
    "Git",
  ],
  "UI/UX Designer": [
    "Figma",
    "Adobe XD",
    "UI/UX Design",
    "Wireframing",
    "Prototyping",
    "Responsive Design",
    "HTML",
    "CSS",
    "Tailwind CSS",
    "SEO",
  ],
  "Cybersecurity Analyst": [
    "Linux",
    "Wireshark",
    "Nmap",
    "OWASP",
    "Python",
    "SQL",
    "AWS",
    "Docker",
    "Git",
    "CI/CD",
  ],
};

export const SKILL_CATEGORIES: SkillCategory[] = [
  "Frontend",
  "Backend & APIs",
  "Data & AI",
  "Cloud & DevOps",
  "Mobile & QA",
  "CS & Design",
];

export const SKILL_CATALOG: SkillEntry[] = [
  // Frontend
  { name: "HTML", category: "Frontend", aliases: ["html5", "markup"] },
  { name: "CSS", category: "Frontend", aliases: ["css3", "stylesheets"] },
  { name: "JavaScript", category: "Frontend", aliases: ["js", "es6", "ecmascript"] },
  { name: "TypeScript", category: "Frontend", aliases: ["ts"] },
  { name: "React", category: "Frontend", aliases: ["reactjs", "react.js"] },
  { name: "Next.js", category: "Frontend", aliases: ["nextjs", "next"] },
  { name: "Vue.js", category: "Frontend", aliases: ["vue", "vuejs"] },
  { name: "Angular", category: "Frontend", aliases: ["angularjs"] },
  { name: "Tailwind CSS", category: "Frontend", aliases: ["tailwind", "tailwindcss"] },
  { name: "Bootstrap", category: "Frontend", aliases: ["bs5"] },
  { name: "Redux", category: "Frontend", aliases: ["redux toolkit", "rtk"] },
  { name: "Sass", category: "Frontend", aliases: ["scss"] },
  { name: "Responsive Design", category: "Frontend", aliases: ["rwd", "mobile first"] },
  { name: "SEO", category: "Frontend", aliases: ["search engine optimization"] },

  // Backend & APIs
  { name: "Node.js", category: "Backend & APIs", aliases: ["node", "nodejs"] },
  { name: "Express.js", category: "Backend & APIs", aliases: ["express", "expressjs"] },
  { name: "NestJS", category: "Backend & APIs", aliases: ["nest"] },
  { name: "Python", category: "Backend & APIs", aliases: ["py", "python3"] },
  { name: "FastAPI", category: "Backend & APIs", aliases: ["fast api"] },
  { name: "Django", category: "Backend & APIs", aliases: ["drf"] },
  { name: "Flask", category: "Backend & APIs", aliases: ["python flask"] },
  { name: "Java", category: "Backend & APIs", aliases: ["core java", "jdk"] },
  { name: "Spring Boot", category: "Backend & APIs", aliases: ["spring", "springboot"] },
  { name: "PHP", category: "Backend & APIs", aliases: ["php8"] },
  { name: "Laravel", category: "Backend & APIs", aliases: ["php laravel"] },
  { name: "Go", category: "Backend & APIs", aliases: ["golang"] },
  { name: "C#", category: "Backend & APIs", aliases: ["csharp"] },
  { name: ".NET", category: "Backend & APIs", aliases: ["dotnet", "asp.net"] },
  { name: "REST APIs", category: "Backend & APIs", aliases: ["rest", "api", "restful"] },
  { name: "GraphQL", category: "Backend & APIs", aliases: ["gql", "apollo"] },
  { name: "SQL", category: "Backend & APIs", aliases: ["structured query language"] },
  { name: "PostgreSQL", category: "Backend & APIs", aliases: ["postgres", "pg"] },
  { name: "MySQL", category: "Backend & APIs", aliases: ["mariadb"] },
  { name: "SQLite", category: "Backend & APIs", aliases: ["sqlite3"] },
  { name: "MongoDB", category: "Backend & APIs", aliases: ["mongo", "nosql"] },
  { name: "Redis", category: "Backend & APIs", aliases: ["cache"] },
  { name: "Firebase", category: "Backend & APIs", aliases: ["firestore"] },
  { name: "Supabase", category: "Backend & APIs", aliases: ["pgvector"] },

  // Data & AI
  { name: "Excel", category: "Data & AI", aliases: ["ms excel", "spreadsheets"] },
  { name: "Power BI", category: "Data & AI", aliases: ["powerbi", "dax"] },
  { name: "Tableau", category: "Data & AI", aliases: ["bi"] },
  { name: "Pandas", category: "Data & AI", aliases: ["dataframe"] },
  { name: "NumPy", category: "Data & AI", aliases: ["np"] },
  { name: "Matplotlib", category: "Data & AI", aliases: ["plotting"] },
  { name: "Seaborn", category: "Data & AI", aliases: ["sns"] },
  { name: "Statistics", category: "Data & AI", aliases: ["stats", "probability"] },
  { name: "Data Visualization", category: "Data & AI", aliases: ["dataviz", "charts"] },
  { name: "Data Cleaning", category: "Data & AI", aliases: ["wrangling"] },
  { name: "ETL", category: "Data & AI", aliases: ["data pipeline"] },
  { name: "Apache Spark", category: "Data & AI", aliases: ["spark"] },
  { name: "PySpark", category: "Data & AI", aliases: ["spark python"] },
  { name: "Scikit-learn", category: "Data & AI", aliases: ["sklearn", "scikit learn"] },
  { name: "Machine Learning", category: "Data & AI", aliases: ["ml"] },
  { name: "Deep Learning", category: "Data & AI", aliases: ["dl", "neural networks"] },
  { name: "TensorFlow", category: "Data & AI", aliases: ["tf", "keras"] },
  { name: "PyTorch", category: "Data & AI", aliases: ["torch"] },
  { name: "NLP", category: "Data & AI", aliases: ["natural language processing"] },
  { name: "OpenCV", category: "Data & AI", aliases: ["cv", "computer vision"] },
  { name: "LangChain", category: "Data & AI", aliases: ["llm", "rag", "genai"] },

  // Cloud & DevOps
  { name: "Git", category: "Cloud & DevOps", aliases: ["github", "gitlab", "version control"] },
  { name: "Docker", category: "Cloud & DevOps", aliases: ["containers", "dockerfile"] },
  { name: "Kubernetes", category: "Cloud & DevOps", aliases: ["k8s"] },
  { name: "AWS", category: "Cloud & DevOps", aliases: ["amazon web services", "ec2", "s3"] },
  { name: "Azure", category: "Cloud & DevOps", aliases: ["microsoft azure"] },
  { name: "GCP", category: "Cloud & DevOps", aliases: ["google cloud"] },
  { name: "Linux", category: "Cloud & DevOps", aliases: ["ubuntu", "bash", "shell"] },
  { name: "CI/CD", category: "Cloud & DevOps", aliases: ["cicd", "github actions"] },
  { name: "Terraform", category: "Cloud & DevOps", aliases: ["iac"] },
  { name: "Jenkins", category: "Cloud & DevOps", aliases: ["pipeline"] },
  { name: "Ansible", category: "Cloud & DevOps", aliases: ["automation"] },
  { name: "Prometheus", category: "Cloud & DevOps", aliases: ["monitoring"] },
  { name: "Grafana", category: "Cloud & DevOps", aliases: ["observability"] },
  { name: "Wireshark", category: "Cloud & DevOps", aliases: ["packet analysis"] },
  { name: "Nmap", category: "Cloud & DevOps", aliases: ["network scanning"] },
  { name: "OWASP", category: "Cloud & DevOps", aliases: ["security", "appsec"] },

  // Mobile & QA
  { name: "Kotlin", category: "Mobile & QA", aliases: ["android kotlin"] },
  { name: "Jetpack Compose", category: "Mobile & QA", aliases: ["compose"] },
  { name: "Flutter", category: "Mobile & QA", aliases: ["flutter app"] },
  { name: "Dart", category: "Mobile & QA", aliases: ["flutter dart"] },
  { name: "React Native", category: "Mobile & QA", aliases: ["rn", "expo"] },
  { name: "Swift", category: "Mobile & QA", aliases: ["swiftui", "ios"] },
  { name: "Testing", category: "Mobile & QA", aliases: ["qa", "unit testing"] },
  { name: "Jest", category: "Mobile & QA", aliases: ["vitest"] },
  { name: "Pytest", category: "Mobile & QA", aliases: ["python testing"] },
  { name: "Selenium", category: "Mobile & QA", aliases: ["webdriver"] },
  { name: "Playwright", category: "Mobile & QA", aliases: ["e2e"] },
  { name: "Cypress", category: "Mobile & QA", aliases: ["cypress.io"] },

  // CS & Design
  { name: "C++", category: "CS & Design", aliases: ["cpp", "stl"] },
  { name: "DSA", category: "CS & Design", aliases: ["data structures", "algorithms", "leetcode"] },
  { name: "OOP", category: "CS & Design", aliases: ["oops", "object oriented"] },
  { name: "System Design", category: "CS & Design", aliases: ["lld", "hld", "architecture"] },
  { name: "Figma", category: "CS & Design", aliases: ["ui design"] },
  { name: "Adobe XD", category: "CS & Design", aliases: ["xd"] },
  { name: "UI/UX Design", category: "CS & Design", aliases: ["ui", "ux", "user experience"] },
  { name: "Wireframing", category: "CS & Design", aliases: ["mockups"] },
  { name: "Prototyping", category: "CS & Design", aliases: ["interactive prototype"] },
];

export interface SkillSuggestionMatch extends SkillEntry {
  matchedAlias?: string;
  isRoleRecommended: boolean;
}

export function getSuggestedSkillsForRole(role: string): string[] {
  const exact = ROLE_SUGGESTIONS[role];
  if (exact) return exact;
  const lowered = role.toLowerCase();
  const fuzzyKey = Object.keys(ROLE_SUGGESTIONS).find(
    (k) => lowered.includes(k.toLowerCase()) || k.toLowerCase().includes(lowered)
  );
  if (fuzzyKey) return ROLE_SUGGESTIONS[fuzzyKey];
  return ROLE_SUGGESTIONS["Web Developer"];
}

export function searchSkills(
  query: string,
  existingSkills: string[],
  rolePreferredSkills: string[] = [],
  limit = 8
): SkillSuggestionMatch[] {
  const q = query.trim().toLowerCase();
  const existingSet = new Set(existingSkills.map((s) => s.toLowerCase()));
  const roleSet = new Set(rolePreferredSkills.map((s) => s.toLowerCase()));

  const scored: { entry: SkillSuggestionMatch; score: number }[] = [];

  for (const item of SKILL_CATALOG) {
    if (existingSet.has(item.name.toLowerCase())) continue;
    const isRoleRecommended = roleSet.has(item.name.toLowerCase());

    if (!q) {
      scored.push({
        entry: { ...item, isRoleRecommended },
        score: isRoleRecommended ? 100 : 10,
      });
      continue;
    }

    const nameLower = item.name.toLowerCase();
    const aliasHit = item.aliases.find((a) => a.toLowerCase().includes(q));

    let score = 0;
    if (nameLower === q) score = 200;
    else if (nameLower.startsWith(q)) score = 150;
    else if (item.aliases.some((a) => a.toLowerCase() === q)) score = 140;
    else if (item.aliases.some((a) => a.toLowerCase().startsWith(q))) score = 120;
    else if (nameLower.includes(q)) score = 90;
    else if (aliasHit) score = 75;
    else if (item.category.toLowerCase().includes(q)) score = 40;

    if (score > 0) {
      if (isRoleRecommended) score += 25;
      scored.push({
        entry: {
          ...item,
          isRoleRecommended,
          matchedAlias: !nameLower.includes(q) && aliasHit ? aliasHit : undefined,
        },
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
  return scored.slice(0, limit).map((s) => s.entry);
}

export function searchRoles(query: string, presetRoles: string[], limit = 10): string[] {
  const allRoles = Array.from(new Set([...presetRoles, ...EXTRA_ROLE_SUGGESTIONS]));
  const q = query.trim().toLowerCase();
  if (!q) return allRoles.slice(0, limit);
  const starts = allRoles.filter((r) => r.toLowerCase().startsWith(q));
  const contains = allRoles.filter(
    (r) => !r.toLowerCase().startsWith(q) && r.toLowerCase().includes(q)
  );
  return [...starts, ...contains].slice(0, limit);
}
