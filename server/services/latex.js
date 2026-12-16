// Builds a .tex resume from the resume data. No AI: the same data always gives the same file,
// and nothing in it can be invented.
const SPECIAL = {
    "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "$": "\\$", "&": "\\&", "#": "\\#", "%": "\\%", "_": "\\_",
    "^": "\\textasciicircum{}", "~": "\\textasciitilde{}",
    "–": "--", "—": "---", "‘": "`", "’": "'", "“": "``", "”": "''", "•": "\\textbullet{}", "…": "\\ldots{}", "₹": "Rs.\\ ", "\u00a0": " ",
};
const tex = (v) => String(v ?? "")
    .replace(/[\\{}$&#%_^~–—‘’“”•…₹\u00a0]/g, (c) => SPECIAL[c])
    .replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s*\n\s*/g, " ").trim();
const list = (v) => (Array.isArray(v) ? v : []).filter(Boolean);
const names = (v) => list(v).map((x) => tex(typeof x === "object" ? x.name || x.title : x)).filter(Boolean).join(", ");
const link = (url, label) => {
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return /^https?:\/\/[^\s{}\\]+$/i.test(href) ? `\\href{${href.replace(/([%#&_])/g, "\\$1")}}{${tex(label || url)}}` : tex(label || url);
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d) => String(d || "").replace(/^(\d{4})-(0[1-9]|1[0-2])(-\d\d.*)?$/, (_, y, m) => `${MONTHS[m - 1]} ${y}`);
const dates = (e) => tex([day(e.start || e.start_date), day(e.end || e.end_date)].filter(Boolean).join(" – "));
const degree = (e) => {
    const name = tex(e.degree), field = tex(e.field || e.field_of_study);
    return name.toLowerCase().includes(field.toLowerCase()) ? name : [name, field].filter(Boolean).join(", ");
};
const bullets = (text) => {
    const items = String(text || "").split(/\n+|(?:^|\s)[•▪]\s+/).map((s) => tex(s.replace(/^[-*]\s+/, ""))).filter(Boolean);
    if (!items.length) return "";
    return items.length === 1 ? `${items[0]}\n\n` : `\\begin{itemize}\n${items.map((i) => `  \\item {}${i}`).join("\n")}\n\\end{itemize}\n`;
};

const STYLE = {
    classic: { font: "", heading: "\\large\\scshape", rule: "\\titlerule", color: "000000" },
    modern: { font: "\\renewcommand{\\familydefault}{\\sfdefault}", heading: "\\large\\bfseries\\color{accent}", rule: "\\titlerule", color: "1F4E79" },
    minimal: { font: "\\renewcommand{\\familydefault}{\\sfdefault}", heading: "\\normalsize\\bfseries", rule: "", color: "333333" },
};
const ORDER = ["summary", "experience", "projects", "education", "skills", "soft_skills", "certifications"];

function resumeLatex(data = {}, template = "classic") {
    const name = Object.hasOwn(STYLE, template) ? template : "classic";
    const style = STYLE[name];
    const layout = (data.template_layouts || {})[name] || {};
    const chosen = [layout.section_order, layout.left_column, layout.right_column, layout.top_section, layout.bottom_grid].flatMap(list);
    const order = [...new Set([...chosen, ...ORDER])].filter((s) => ORDER.includes(s));

    const row = (left, right) => `\\noindent\\textbf{${left}}${right ? `\\hfill ${right}` : ""}\\par\n`;
    const italic = (text) => (text ? `\\noindent\\textit{${text}}\\par\n` : "");
    const body = {
        summary: () => ["Summary", tex(data.professional_summary)],
        experience: () => ["Experience", list(data.experience).map((e) => row(tex(e.title), dates(e)) + italic(tex(e.company)) + bullets(e.description)).join("\\smallskip\n")],
        projects: () => ["Projects", list(data.projects).map((p) => row(tex(p.name), p.url ? link(p.url, "Link") : "") + bullets(p.description) + italic(names(p.technologies))).join("\\smallskip\n")],
        education: () => ["Education", list(data.education).map((e) => `${row(tex(e.institution), tex(e.year || e.graduation_year))}\\noindent ${degree(e)}\\par\n`).join("\\smallskip\n")],
        skills: () => ["Skills", names(data.technical_skills)],
        soft_skills: () => ["Soft Skills", names(data.soft_skills)],
        certifications: () => ["Certifications", names(data.certifications)],
    };
    const sections = order.map((s) => body[s]()).filter(([, text]) => text).map(([title, text]) => `\\section*{${title}}\n${text}`).join("\n\n");
    const contact = [tex(data.extracted_email), tex(data.extracted_phone), tex(data.extracted_location),
        data.linkedin_url && link(data.linkedin_url, "LinkedIn"), data.portfolio_url && link(data.portfolio_url, "Portfolio")].filter(Boolean).join(" \\textbar{} ");

    return `\\documentclass[11pt,a4paper]{article}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage[margin=2cm]{geometry}
\\usepackage{enumitem}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage[hidelinks]{hyperref}
\\definecolor{accent}{HTML}{${style.color}}
${style.font}
\\setlist[itemize]{leftmargin=*,nosep}
\\titleformat{\\section}{${style.heading}}{}{0em}{}[${style.rule}]
\\titlespacing*{\\section}{0pt}{10pt}{4pt}
\\pagestyle{empty}

\\begin{document}
\\begin{center}
{\\LARGE\\bfseries ${tex(data.extracted_name) || "Resume"}}${data.professional_title ? `\\\\[2pt]\n${tex(data.professional_title)}` : ""}${contact ? `\\\\[2pt]\n{\\small ${contact}}` : ""}
\\end{center}

${sections}

\\end{document}
`;
}

module.exports = { resumeLatex, tex };
