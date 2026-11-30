import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import "./report.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-manrope" });

export const metadata: Metadata = {
  title: "SkillGap Campus — Professional Report",
  description: "Job Market & Student Skill Gap Intelligence Report",
};

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${manrope.variable}`}>
      <head>
        <meta name="color-scheme" content="light" />
      </head>
      <body className="report-body">{children}</body>
    </html>
  );
}
