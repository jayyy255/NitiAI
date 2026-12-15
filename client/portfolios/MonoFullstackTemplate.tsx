"use client"

import { useId } from "react"
import {
  Icon, Photo, TemplateProps, groupSkills, humanizeRole, plural, round, safeUrl, scrollCarousel, seeded, splitRole, yearsOfExperience,
} from "./shared"

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600;700&family=Open+Sans:ital,wght@0,400;0,600;1,400;1,600&display=swap');
.mf.mf{--bg:#121212;--fg:#f5f5f5;--mid:#a6a6a6;--line:#3d3d3d;container-type:inline-size;background:var(--bg);color:var(--fg);font-family:'Open Sans',system-ui,sans-serif;font-size:16px;line-height:1.6;text-align:left}
.mf.mf *{box-sizing:border-box;margin:0;padding:0}
.mf.mf a{color:inherit;text-decoration:none}
.mf.mf ul,.mf.mf ol{list-style:none}
.mf.mf svg{display:block;flex:none}
.mf.mf em{font-style:italic;color:var(--fg)}
.mf.mf :focus-visible{outline:2px solid var(--fg);outline-offset:3px}
.mf.mf .pad{padding:16px}
.mf.mf .frame{position:relative;max-width:1280px;margin:0 auto;border:1px solid #8b8b8b;border-radius:28px;overflow:hidden}
.mf.mf .ring{position:absolute;border:1px solid #2e2e2e;border-radius:50%;pointer-events:none}
.mf.mf .in{position:relative;padding:0 22px}
.mf.mf .top{display:flex;justify-content:space-between;align-items:center;gap:24px;padding-top:24px;padding-bottom:24px}
.mf.mf .who{line-height:1.25;max-width:12ch}
.mf.mf .links{display:none;gap:34px;font-size:14px;color:var(--mid)}
.mf.mf .links a:hover{color:var(--fg)}
.mf.mf h1{font-family:'Fira Code',monospace;font-weight:600;font-size:clamp(36px,10.500cqw,124px);line-height:1.08;letter-spacing:-.04em;overflow-wrap:anywhere}
.mf.mf h1 span{display:block}
.mf.mf h1 .r{text-align:right}
.mf.mf .sub{display:grid;gap:24px;margin-top:24px}
.mf.mf .lead{color:var(--mid);max-width:44ch}
.mf.mf .cta{display:flex;gap:6px;align-items:center}
.mf.mf .pill{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 44px;border-radius:99px;background:var(--fg);color:#121212;font-style:italic;transition:background .2s}
.mf.mf .dot{display:grid;place-items:center;width:52px;height:52px;flex:none;border-radius:50%;background:var(--fg);color:#121212;transition:transform .25s}
.mf.mf .cta:hover .dot{transform:translateX(5px)}
.mf.mf .soc{display:flex;flex-wrap:wrap;gap:10px;margin:36px 0 22px}
.mf.mf .soc a{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 20px;border:1px solid var(--line);border-radius:99px;font-style:italic;font-size:14px;color:var(--mid);overflow-wrap:anywhere}
.mf.mf .soc a:hover{border-color:var(--fg);color:var(--fg)}
.mf.mf .car{position:relative;padding-bottom:72px}
.mf.mf .track{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 22px;scrollbar-width:none}
.mf.mf .track::-webkit-scrollbar{display:none}
.mf.mf .slide{scroll-snap-align:center;flex:0 0 min(100%,720px);display:grid;border:1px solid var(--line);border-radius:24px;overflow:hidden;background:#1b1b1b}
.mf.mf .slide .orb{width:100%;height:190px}
.mf.mf .slide .tx{display:flex;flex-direction:column;align-items:flex-start;padding:24px}
.mf.mf h3{font-family:'Fira Code',monospace;font-weight:500;font-size:20px;line-height:1.35;overflow-wrap:anywhere}
.mf.mf .tx p{color:#c4c4c4;font-size:15px;margin:10px 0 12px}
.mf.mf .tx small{font-family:'Fira Code',monospace;font-size:12.500px;color:var(--mid);margin-bottom:18px}
.mf.mf .tx .cta{margin-top:auto}
.mf.mf .tx .pill{min-height:44px;padding:0 26px;font-size:14px}
.mf.mf .tx .dot{width:44px;height:44px}
.mf.mf .arr{display:flex;justify-content:flex-end;gap:10px;padding:16px 22px 0}
.mf.mf .arr button{display:grid;place-items:center;width:48px;height:48px;border:1px solid #8b8b8b;border-radius:50%;background:var(--bg);color:var(--fg);cursor:pointer}
.mf.mf .arr button:hover{background:var(--fg);color:#121212}
.mf.mf .tag{font-family:'Fira Code',monospace;font-size:14px;font-weight:600}
.mf.mf .about{display:grid;gap:24px;padding-top:24px;padding-bottom:72px}
.mf.mf .say{font-size:18px;color:var(--mid);max-width:52ch}
.mf.mf .bento{display:grid;gap:14px;align-content:start}
.mf.mf .box{border:1px solid var(--line);border-radius:22px;padding:20px 22px;transition:background .2s,color .2s}
.mf.mf .box h3{font-family:'Open Sans',sans-serif;font-size:17px;font-weight:400;margin-bottom:8px}
.mf.mf .box p{font-family:'Fira Code',monospace;font-size:14px;line-height:1.75}
.mf.mf .box.on,.mf.mf .box:hover{background:var(--fg);color:#121212}
.mf.mf .photo{display:block;width:100%;max-width:380px;aspect-ratio:4/4.800;border-radius:24px;filter:grayscale(1);background:#222}
.mf.mf h2{font-family:'Fira Code',monospace;font-weight:600;font-size:clamp(36px,8cqw,88px);letter-spacing:-.04em;line-height:1.1;text-align:right;padding-bottom:20px}
.mf.mf .job{display:grid;gap:2px 24px;padding:18px 22px;border-top:1px solid var(--line);transition:background .15s,color .15s}
.mf.mf .job:hover{background:var(--fg);color:#121212}
.mf.mf .job .when,.mf.mf .job p{color:var(--mid);font-size:14px}
.mf.mf .job:hover .when,.mf.mf .job:hover p{color:#4a4a4a}
.mf.mf .job b{font-weight:400;font-size:17px}
.mf.mf .job .ro{font-family:'Fira Code',monospace;font-size:15px}
.mf.mf .total{text-align:right;color:var(--mid);padding-top:20px;padding-bottom:20px;border-top:1px solid var(--line)}
.mf.mf .end{display:grid;gap:28px;padding-top:56px;padding-bottom:40px}
.mf.mf .mail{font-family:'Fira Code',monospace;font-size:clamp(18px,3.400cqw,38px);overflow-wrap:anywhere;border-bottom:1px solid #8b8b8b;justify-self:start}
.mf.mf .mail:hover{border-color:var(--fg)}
.mf.mf .foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;color:var(--mid);font-size:14px}
@container (min-width:760px){
.mf.mf .pad{padding:28px}
.mf.mf .in{padding-left:48px;padding-right:48px}
.mf.mf .links{display:flex}
.mf.mf .sub{grid-template-columns:1fr auto;align-items:center}
.mf.mf .track{padding:0 calc(50% - 360px)}
.mf.mf .slide{flex-basis:min(82%,720px);grid-template-columns:.800fr 1fr;min-height:300px}
.mf.mf .slide .orb{height:100%}
.mf.mf .arr{justify-content:center}
.mf.mf .about{grid-template-columns:1.350fr 1fr;gap:40px 64px}
.mf.mf .bento{grid-template-columns:1fr 1fr}
.mf.mf .box.on{grid-column:1/-1}
.mf.mf .photo{justify-self:end}
.mf.mf h1{margin-top:28px}
.mf.mf .job{grid-template-columns:150px 1fr 1.300fr;padding:20px 48px;align-items:baseline}
.mf.mf .job p{grid-column:3}
}
@media (prefers-reduced-motion:reduce){.mf.mf *{transition:none!important;scroll-behavior:auto!important}}
`

/** Generated cover: a glassy sphere on a two-tone wash, hue picked from the project name. */
function Orb({ seed, index }: { seed: string; index: number }) {
  const uid = useId()
  const rand = seeded(seed)
  const hue = 205 + ((index * 47) % 150) // spread across blue to magenta
  const cx = round(110 + rand() * 60)
  const cy = round(100 + rand() * 50)
  return (
    <svg className="orb" viewBox="0 0 280 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}b`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={`hsl(${hue} 55% 72%)`} /><stop offset="1" stopColor={`hsl(${hue + 70} 40% 26%)`} /></linearGradient>
        <radialGradient id={`${uid}s`} cx=".35" cy=".3" r=".8"><stop stopColor="#fff" stopOpacity=".95" /><stop offset=".3" stopColor={`hsl(${hue + 30} 80% 76%)`} /><stop offset=".7" stopColor={`hsl(${hue + 80} 60% 42%)`} /><stop offset="1" stopColor={`hsl(${hue} 60% 14%)`} /></radialGradient>
      </defs>
      <rect width="280" height="260" fill={`url(#${uid}b)`} />
      <circle cx={cx} cy={cy} r="72" fill={`url(#${uid}s)`} />
      <g fill="none" stroke="#fff" transform={`rotate(${round(rand() * 70 - 35)} ${cx} ${cy})`}>
        {[1, 2, 3, 4].map((i) => <ellipse key={i} cx={cx} cy={cy} rx={68 + i * 14} ry={14 + i * 11} strokeOpacity={round(0.6 - i * 0.11)} strokeWidth={round(2.4 - i * 0.4)} />)}
      </g>
    </svg>
  )
}

export default function MonoFullstackTemplate({ data }: TemplateProps) {
  const id = useId()
  const role = humanizeRole(data.targetRole)
  const [l1, l2] = splitRole(role)
  const name = data.name || "Your Name"
  const groups = groupSkills(data.skills || [])
  const repos = data.repos || []
  const jobs = data.experiences || []
  const years = yearsOfExperience(jobs)
  const github = data.username ? `https://github.com/${encodeURIComponent(data.username)}` : undefined
  const linkedin = safeUrl(data.linkedinUrl)

  return (
    <div className="mf">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="pad">
        <div className="frame">
          <span className="ring" style={{ width: 340, height: 340, right: -120, top: -170 }} />
          <header>
            <div className="in top">
              <span className="who">{name}</span>
              <nav className="links" aria-label="Sections">
                <a href={`#${id}about`}>About</a>
                {repos.length > 0 && <a href={`#${id}projects`}>Projects</a>}
                {jobs.length > 0 && <a href={`#${id}work`}>Work</a>}
                <a href={`#${id}contacts`}>Contacts</a>
              </nav>
              <span className="tag">{data.location}</span>
            </div>
            <div className="in">
              <h1><span>{l1}</span>{l2 && <span className="r">{l2}</span>}</h1>
              <div className="sub">
                <p className="lead">{data.bio || <>Hello, I&apos;m {name}. Scroll down to see <em>what I work with</em> and how to reach me.</>}</p>
                <a className="cta" href={`#${id}${repos.length ? "projects" : "contacts"}`}><span className="pill">{repos.length ? "Projects" : "Contacts"}</span><span className="dot"><Icon name="arrow" /></span></a>
              </div>
              <div className="soc">
                {github && <a href={github} target="_blank" rel="noreferrer"><Icon name="github" size={16} /> GitHub</a>}
                {linkedin && <a href={linkedin} target="_blank" rel="noreferrer"><Icon name="linkedin" size={16} /> LinkedIn</a>}
                {data.email && <a href={`mailto:${data.email}`}><Icon name="mail" size={16} /> Email</a>}
              </div>
            </div>
          </header>

          {repos.length > 0 && (
            <section className="car" id={`${id}projects`} data-carousel="" aria-label="Projects">
              <div className="track" data-track="" tabIndex={0}>
                {repos.map((r, i) => {
                  const url = safeUrl(r.url)
                  return (
                    <article className="slide" key={`${r.name}${i}`}>
                      <Orb seed={r.name} index={i} />
                      <div className="tx">
                        <h3>{r.name}</h3>
                        <p>{r.description}</p>
                        {r.detectedTools?.length > 0 && <small>{r.detectedTools.slice(0, 6).join(" / ")}</small>}
                        {url && <a className="cta" href={url} target="_blank" rel="noreferrer" aria-label={`View ${r.name}`}><span className="pill">View project</span><span className="dot"><Icon name="arrow" size={16} /></span></a>}
                      </div>
                    </article>
                  )
                })}
              </div>
              {repos.length > 1 && (
                <div className="arr">
                  <button type="button" data-dir="-1" onClick={scrollCarousel} aria-label="Previous project"><Icon name="arrowLeft" /></button>
                  <button type="button" data-dir="1" onClick={scrollCarousel} aria-label="Next project"><Icon name="arrow" /></button>
                </div>
              )}
            </section>
          )}

          <section className="in about" id={`${id}about`}>
            <h2 className="tag" style={{ fontSize: 14, textAlign: "left", letterSpacing: 0, padding: 0 }}>…/About me…</h2>
            <p className="say">Hello! I&apos;m {name}, a <em>{role.toLowerCase()}</em>{data.location && <> in {data.location}</>}.{years && <> My work spans <em>{years} {plural(years, "year")}</em>.</>}</p>
            <div className="bento">
              {groups.map((g, i) => <div className={i === 0 ? "box on" : "box"} key={g.title}><h3>{g.title}</h3><p>{g.skills.join(" / ")}</p></div>)}
            </div>
            <Photo data={data} className="photo" />
          </section>

          {jobs.length > 0 && (
            <section id={`${id}work`}>
              <div className="in"><h2>Work</h2></div>
              <ol>
                {jobs.map((e, i) => (
                  <li className="job" key={`${e.company}${i}`}>
                    <span className="when">{e.period}</span>
                    <b>{e.company}</b>
                    <span className="ro">{e.role}</span>
                    {e.desc && <p>{e.desc}</p>}
                  </li>
                ))}
              </ol>
              <p className="in total">{jobs.length} {plural(jobs.length, "position")}{years && <><br /><em>{years} {plural(years, "year")}</em></>}</p>
            </section>
          )}

          <footer className="in end" id={`${id}contacts`}>
            <span className="tag">…/Contacts…</span>
            {data.email && <a className="mail" href={`mailto:${data.email}`}>{data.email}</a>}
            <div className="foot"><span>© {new Date().getFullYear()} {name}</span><span>{data.location}</span></div>
          </footer>
        </div>
      </div>
    </div>
  )
}
