"use client"

import { useId } from "react"
import {
  Icon, TemplateProps, groupSkills, humanizeRole, initials, plural, round, safeUrl, seeded, yearsOfExperience,
} from "./shared"

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Pixelify+Sans:wght@400;500;600&family=Silkscreen&display=swap');
.ps.ps{--fg:#fff;--mid:#9b9b9b;--line:#4a4a4a;container-type:inline-size;background:#000;color:var(--fg);font-family:Montserrat,system-ui,sans-serif;font-size:15px;line-height:1.6;text-align:left}
.ps.ps *{box-sizing:border-box;margin:0;padding:0}
.ps.ps a{color:inherit;text-decoration:none}
.ps.ps ul,.ps.ps ol{list-style:none}
.ps.ps svg{display:block;flex:none}
.ps.ps :focus-visible{outline:2px solid #fff;outline-offset:3px}
.ps.ps .in{max-width:1240px;margin:0 auto;padding:0 22px}
.ps.ps .px{font-family:'Pixelify Sans',monospace;font-weight:500;text-transform:uppercase;letter-spacing:.03em}
.ps.ps .cut{border-top:1px dotted var(--line)}
.ps.ps .top{position:relative;display:flex;align-items:center;justify-content:space-between;padding-top:24px;padding-bottom:24px}
.ps.ps .logo{font-size:32px;line-height:1}
.ps.ps .menu summary{display:flex;align-items:center;gap:14px;min-height:44px;cursor:pointer;list-style:none;font-size:14px}
.ps.ps .menu summary::-webkit-details-marker{display:none}
.ps.ps .bars{display:grid;gap:6px;width:28px}
.ps.ps .bars i{height:3px;background:#fff;transition:margin .2s}
.ps.ps .bars i:nth-child(1){margin-left:8px;margin-right:4px}.ps.ps .bars i:nth-child(2){margin-right:8px}.ps.ps .bars i:nth-child(3){margin-left:5px}
.ps.ps .menu[open] .bars i,.ps.ps .menu:hover .bars i{margin:0}
.ps.ps .menu ul{position:absolute;right:22px;top:76px;z-index:5;min-width:210px;background:#fff;color:#000}
.ps.ps .menu li a{display:block;padding:12px 20px;font-weight:500}
.ps.ps .menu li a:hover{background:#000;color:#fff;box-shadow:inset 0 0 0 1px #fff}
.ps.ps .hero{display:grid;gap:32px;padding-top:24px;padding-bottom:56px;align-items:center}
.ps.ps h1{font-family:'Pixelify Sans',monospace;font-weight:500;text-transform:uppercase;font-size:clamp(42px,11.500cqw,92px);line-height:1.02;letter-spacing:.01em;overflow-wrap:anywhere}
.ps.ps .lead{color:var(--mid);max-width:46ch;margin:22px 0 28px}
.ps.ps .btn{display:inline-flex;align-items:center;justify-content:space-between;gap:36px;min-height:48px;padding:0 20px;border:1px solid #fff;font-size:13.500px;font-weight:500;transition:background .2s,color .2s}
.ps.ps .btn:hover,.ps.ps .btn.on{background:#fff;color:#000}
.ps.ps .btn.on:hover{background:#000;color:#fff}
.ps.ps .scene{width:100%;max-width:560px;height:auto;justify-self:center}
.ps.ps .latest{position:relative;display:grid;gap:28px;padding-top:56px;padding-bottom:56px}
.ps.ps .side{font-size:14px;letter-spacing:.06em;color:#fff}
.ps.ps .poster{display:block;width:100%;height:auto}
.ps.ps h3{font-size:20px;font-weight:500;line-height:1.3;text-transform:uppercase;overflow-wrap:anywhere}
.ps.ps h3:after{content:"";display:block;width:30px;height:3px;background:#fff;margin-top:12px}
.ps.ps dl{display:grid;gap:14px;margin:26px 0 30px}
.ps.ps dl div{display:grid;grid-template-columns:22px 1fr;gap:12px}
.ps.ps dt{display:contents}
.ps.ps dt svg{margin-top:3px;color:var(--mid)}
.ps.ps dd span{color:var(--mid)}
.ps.ps .why{display:grid;gap:32px;padding-top:56px;padding-bottom:56px;align-items:center}
.ps.ps .why .glyph{width:210px;height:auto}
.ps.ps .why p{color:var(--mid);margin-top:20px;max-width:64ch}
.ps.ps .stats{display:grid;grid-template-columns:repeat(2,1fr);padding-top:40px;padding-bottom:40px;row-gap:28px;text-align:center}
.ps.ps .stats b{display:block;font-family:Silkscreen,monospace;font-size:40px;line-height:1.2;font-weight:400}
.ps.ps .stats span{color:var(--mid);font-size:14px}
.ps.ps .split{display:grid;gap:32px;padding-top:64px;padding-bottom:64px}
.ps.ps h2{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;font-family:'Pixelify Sans',monospace;font-weight:500;text-transform:uppercase;font-size:clamp(32px,6cqw,54px);line-height:1.05}
.ps.ps h2 i{width:22px;height:22px;background:#fff;flex:none;margin-top:8px}
.ps.ps .note{color:var(--mid);margin-top:18px;max-width:48ch}
.ps.ps .tiles{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));margin-top:32px}
.ps.ps .tile{position:relative;display:flex;flex-direction:column;min-height:320px;padding:20px;overflow:hidden;background:#111;isolation:isolate}
.ps.ps .tile>svg.poster{position:absolute;inset:0;width:100%;height:100%;z-index:-2;transition:transform .5s}
.ps.ps .tile:hover>svg.poster{transform:scale(1.050)}
.ps.ps .tile:before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(#000 10%,#000000b8 55%,#00000040)}
.ps.ps .tile p{margin-top:14px;font-size:14px;color:#dcdcdc;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
.ps.ps .tile .btn{margin-top:auto;align-self:flex-start;gap:20px;min-height:44px}
.ps.ps .tile small{margin:14px 0 18px;font-size:12.500px;color:#dcdcdc}
.ps.ps .skills{margin-top:32px}
.ps.ps .skills li{display:grid;gap:4px;padding:18px 0;border-top:1px dotted var(--line)}
.ps.ps .skills b{font-weight:500;text-transform:uppercase}
.ps.ps .skills span{color:var(--mid)}
.ps.ps .jobs li{padding:22px 0;border-top:1px dotted var(--line)}
.ps.ps .jobs .when{font-size:14px}
.ps.ps .jobs b{display:block;font-weight:500;font-size:17px;margin-top:4px}
.ps.ps .jobs p{color:var(--mid);margin-top:6px}
.ps.ps .foot{display:flex;flex-wrap:wrap;gap:14px 28px;justify-content:space-between;align-items:center;padding-top:30px;padding-bottom:34px;font-size:13.500px;color:var(--mid)}
.ps.ps .foot div{display:flex;flex-wrap:wrap;gap:8px 20px}
.ps.ps .foot a{color:#fff;text-decoration:underline;text-underline-offset:3px;text-transform:uppercase;overflow-wrap:anywhere}
.ps.ps .foot a:hover{text-decoration-thickness:2px}
@container (min-width:760px){
.ps.ps .in{padding-left:48px;padding-right:48px}
.ps.ps .menu ul{right:48px}
.ps.ps .hero{grid-template-columns:1.050fr 1fr;padding-bottom:72px}
.ps.ps h1{font-size:clamp(46px,7.200cqw,92px)}
.ps.ps .latest{grid-template-columns:24px 300px 1fr;gap:28px;align-items:stretch}
.ps.ps .side{writing-mode:vertical-rl;transform:rotate(180deg);text-align:left}
.ps.ps .why{grid-template-columns:300px 1fr;gap:60px}
.ps.ps .stats{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}
.ps.ps .stats div+div{border-left:1px dotted var(--line)}
.ps.ps .split{grid-template-columns:1fr 1fr;gap:0}
.ps.ps .split>div:first-child{padding-right:44px}
.ps.ps .split>div+div{padding-left:44px;border-left:1px dotted var(--line)}
}
@media (prefers-reduced-motion:no-preference){
.ps.ps .fl{animation:ps-fl 7s ease-in-out infinite alternate}
.ps.ps .fl.b{animation-duration:9s;animation-direction:alternate-reverse}
}
@media (prefers-reduced-motion:reduce){.ps.ps *{transition:none!important}}
@keyframes ps-fl{from{transform:translateY(-7px)}to{transform:translateY(7px)}}
`

/** Isometric cube outline centred on (x, y) with edge length s. */
function Cube({ x, y, s, solid }: { x: number; y: number; s: number; solid?: boolean }) {
  const w = round(s * 0.866)
  const h = s / 2
  const top = `M${x} ${y - s}L${x + w} ${y - h}L${x} ${y}L${x - w} ${y - h}Z`
  const left = `M${x - w} ${y - h}L${x} ${y}L${x} ${y + s}L${x - w} ${y + h}Z`
  const right = `M${x + w} ${y - h}L${x} ${y}L${x} ${y + s}L${x + w} ${y + h}Z`
  if (solid) return <g stroke="none"><path d={top} fill="#fff" /><path d={left} fill="#9a9a9a" /><path d={right} fill="#555" /></g>
  return (
    <g fill="none">
      <path d={`M${x} ${y + s}L${x} ${y}M${x} ${y - s}L${x} ${y}M${x - w} ${y + h}L${x} ${y}L${x + w} ${y + h}`} stroke="#6d6d6d" strokeWidth="1.500" />
      <path d={`${top}M${x - w} ${y - h}V${y + h}L${x} ${y + s}L${x + w} ${y + h}V${y - h}`} stroke="#e8e8e8" strokeWidth="3" strokeLinejoin="round" />
    </g>
  )
}

/** Hero artwork: wire cubes, scattered voxels and a faceted gem. */
function Scene() {
  const rand = seeded("pixel-studio")
  const voxels = Array.from({ length: 30 }, () => ({ x: round(20 + rand() * 400), y: round(50 + rand() * 360), s: round(3 + rand() * 4) }))
  const ring = (r: number, off: number) => Array.from({ length: 6 }, (_, i) => {
    const a = ((i * 60 + off) * Math.PI) / 180
    return [round(375 + r * Math.cos(a)), round(115 + r * Math.sin(a))]
  })
  const outer = ring(92, 18)
  const inner = ring(46, 48)
  const shades = ["#f4f4f4", "#8b8b8b", "#c9c9c9", "#4b4b4b", "#a9a9a9", "#666"]
  return (
    <svg className="scene" viewBox="0 0 480 440" aria-hidden="true">
      <g>{voxels.map((v, i) => <Cube key={i} {...v} solid />)}</g>
      <g className="fl"><Cube x={105} y={150} s={58} /><Cube x={295} y={285} s={54} /></g>
      <g className="fl b"><Cube x={62} y={255} s={54} /><Cube x={188} y={330} s={62} /><Cube x={120} y={340} s={26} solid /></g>
      <g className="fl" stroke="#fff" strokeWidth=".8" strokeLinejoin="round">
        {outer.map((p, i) => {
          const n = outer[(i + 1) % 6], a = inner[i], b = inner[(i + 5) % 6]
          return <g key={i}><path d={`M${p}L${n}L${a}Z`} fill={shades[i]} fillOpacity=".75" /><path d={`M${p}L${a}L${b}Z`} fill={shades[(i + 3) % 6]} fillOpacity=".6" /></g>
        })}
        <path d={`M${inner.join("L")}Z`} fill="#dcdcdc" fillOpacity=".8" />
        <path d={`M${inner[0]}L${inner[2]}L${inner[4]}Z`} fill="#fff" fillOpacity=".7" />
      </g>
    </svg>
  )
}

/** Generated black-and-white poster, one of four patterns chosen by the project name. */
function Poster({ seed, index }: { seed: string; index: number }) {
  const uid = useId()
  const rand = seeded(seed)
  const kind = index % 4 // neighbours always differ
  const tilt = round(rand() * 60 - 30)
  return (
    <svg className="poster" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id={uid} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f2f2f2" /><stop offset="1" stopColor="#3a3a3a" /></linearGradient></defs>
      <rect width="300" height="400" fill="#161616" />
      {kind === 0 && Array.from({ length: 13 }, (_, i) => (
        <path key={i} d={`M${round(rand() * 300)} ${round(rand() * 400)}l${round(90 + rand() * 170)} ${round(rand() * 90 - 45)}l${round(-20 - rand() * 40)} ${round(24 + rand() * 40)}l-${round(80 + rand() * 120)} ${round(rand() * 40)}Z`} fill={`url(#${uid})`} opacity={round(0.35 + rand() * 0.6)} transform={`rotate(${tilt} 150 200)`} />
      ))}
      {kind === 1 && Array.from({ length: 12 * 16 }, (_, i) => {
        const x = 12 + (i % 12) * 25, y = 12 + Math.floor(i / 12) * 25
        const d = Math.hypot(x - 150 - tilt * 2, y - 240) / 260
        return <circle key={i} cx={x} cy={y} r={round(Math.max(1, 12 * (1 - d)))} fill="#e4e4e4" />
      })}
      {kind === 2 && (
        <g fill="none" stroke="#dcdcdc" transform={`translate(${150 + tilt * 2} 270)`}>
          {Array.from({ length: 15 }, (_, i) => <circle key={i} r={14 + i * 17} strokeWidth={round(1 + rand() * 9)} opacity={round(0.9 - i * 0.045)} />)}
        </g>
      )}
      {kind === 3 && Array.from({ length: 4 * 5 }, (_, i) => (
        <Cube key={i} x={40 + (i % 4) * 74 + (Math.floor(i / 4) % 2) * 37} y={90 + Math.floor(i / 4) * 72} s={round(24 + rand() * 14)} solid={rand() > 0.35} />
      ))}
    </svg>
  )
}

/** Metaball-style monogram: dots on a grid joined by rounded bridges, unique per name. */
function Glyph({ seed }: { seed: string }) {
  const rand = seeded(seed)
  const on = Array.from({ length: 15 }, (_, i) => (i % 5 < 2 || rand() > 0.35) && rand() > 0.12)
  const at = (i: number) => [26 + (i % 5) * 42, 26 + Math.floor(i / 5) * 42]
  return (
    <svg className="glyph" viewBox="0 0 220 136" aria-hidden="true" stroke="#fff" strokeLinecap="round">
      {on.map((v, i) => {
        if (!v) return null
        const [x, y] = at(i)
        const right = i % 5 < 4 && on[i + 1]
        const diag = i % 5 < 4 && i < 10 && on[i + 6] && !right
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="17" fill="#fff" stroke="none" />
            {right && <path d={`M${x} ${y}h42`} strokeWidth="18" />}
            {diag && <path d={`M${x} ${y}l42 42`} strokeWidth="18" />}
          </g>
        )
      })}
    </svg>
  )
}

export default function PixelStudioTemplate({ data }: TemplateProps) {
  const id = useId()
  const role = humanizeRole(data.targetRole)
  const name = data.name || "Your Name"
  const groups = groupSkills(data.skills || [])
  const [latest, ...more] = data.repos || []
  const jobs = data.experiences || []
  const years = yearsOfExperience(jobs)
  const github = data.username ? `https://github.com/${encodeURIComponent(data.username)}` : undefined
  const linkedin = safeUrl(data.linkedinUrl)
  const latestUrl = safeUrl(latest?.url)
  const projects = data.repos?.length || 0

  const stats = ([
    years && [`${years}+`, `${plural(years, "year")} of experience`],
    projects > 0 && [projects, plural(projects, "project")],
    data.skills?.length > 0 && [data.skills.length, "technologies"],
    jobs.length > 0 && [jobs.length, plural(jobs.length, "position")],
  ].filter(Boolean)) as Array<[string | number, string]>

  const facts = latest ? ([
    ["layers", "Stack", latest.detectedTools?.join(", ")],
    ["terminal", "Description", latest.description],
  ].filter((f) => f[2]) as Array<["layers" | "terminal", string, string]>) : []

  return (
    <div className="ps">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <header className="in top">
        <span className="logo px">{initials(name)}</span>
        <details className="menu">
          <summary>MENU <span className="bars"><i /><i /><i /></span></summary>
          <ul>
            {projects > 0 && <li><a href={`#${id}work`}>Projects</a></li>}
            <li><a href={`#${id}about`}>About</a></li>
            {groups.length > 0 && <li><a href={`#${id}stack`}>Stack</a></li>}
            <li><a href={`#${id}contact`}>Contact</a></li>
          </ul>
        </details>
      </header>

      <section className="in hero">
        <div>
          <h1>{name}</h1>
          <p className="lead">{role}{data.location && ` based in ${data.location}`}.</p>
          <a className="btn" href={projects ? `#${id}work` : `mailto:${data.email}`}>{projects ? "BROWSE PROJECTS" : "WRITE TO ME"} <Icon name="arrowUpRight" size={16} /></a>
        </div>
        <Scene />
      </section>

      {latest && (
        <div className="cut" id={`${id}work`}>
          <section className="in latest">
            <span className="side">FEATURED PROJECT</span>
            <Poster seed={latest.name} index={0} />
            <div>
              <h3>{latest.name}</h3>
              <dl>{facts.map(([icon, k, v]) => <div key={k}><dt><Icon name={icon} /></dt><dd><span>{k}: </span>{v}</dd></div>)}</dl>
              {latestUrl && <a className="btn on" href={latestUrl} target="_blank" rel="noreferrer">OPEN PROJECT <Icon name="arrowUpRight" size={16} /></a>}
            </div>
          </section>
        </div>
      )}

      <div className="cut" id={`${id}about`}>
        <section className="in why">
          <Glyph seed={name} />
          <div>
            <h3>About me</h3>
            <p>{data.bio || `I'm ${name}, a ${role.toLowerCase()}${data.location ? ` in ${data.location}` : ""}.`}</p>
          </div>
        </section>
      </div>

      {stats.length > 1 && (
        <div className="cut"><section className="in stats">{stats.map(([n, l]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}</section></div>
      )}

      {more.length > 0 && (
        <div className="cut">
          <section className="in" style={{ paddingTop: 64, paddingBottom: 64 }}>
            <h2>More projects <i /></h2>
            <div className="tiles">
              {more.map((r, i) => {
                const url = safeUrl(r.url)
                return (
                  <article className="tile" key={`${r.name}${i}`}>
                    <Poster seed={r.name} index={i + 1} />
                    <h3>{r.name}</h3>
                    <p>{r.description}</p>
                    <small>{(r.detectedTools || []).slice(0, 4).join(", ")}</small>
                    {url && <a className="btn on" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${r.name}`}>OPEN <Icon name="arrowUpRight" size={16} /></a>}
                  </article>
                )
              })}
            </div>
          </section>
        </div>
      )}

      {(groups.length > 0 || jobs.length > 0) && (
        <div className="cut" id={`${id}stack`}>
          <section className="in split" style={groups.length && jobs.length ? undefined : { gridTemplateColumns: "1fr" }}>
            {groups.length > 0 && (
              <div>
                <h2>Stack <i /></h2>
                <ul className="skills">{groups.map((g) => <li key={g.title}><b>{g.title}</b><span>{g.skills.join(", ")}</span></li>)}</ul>
              </div>
            )}
            {jobs.length > 0 && (
              <div>
                <h2>Experience <i style={{ background: "#3c3c3c" }} /></h2>
                <ol className="jobs skills" style={{ marginTop: 32 }}>
                  {jobs.map((e, i) => <li key={`${e.company}${i}`}><span className="when">{e.period}</span><b style={{ textTransform: "none" }}>{e.role}, {e.company}</b><p style={{ marginTop: 2 }}>{e.desc}</p></li>)}
                </ol>
              </div>
            )}
          </section>
        </div>
      )}

      <footer className="cut" id={`${id}contact`}>
        <div className="in foot">
          <div>
            {github && <a href={github} target="_blank" rel="noreferrer">GitHub</a>}
            {linkedin && <a href={linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
          </div>
          <span>© {new Date().getFullYear()} {name}</span>
          <div>{data.email && <a href={`mailto:${data.email}`}>{data.email}</a>}</div>
        </div>
      </footer>
    </div>
  )
}
